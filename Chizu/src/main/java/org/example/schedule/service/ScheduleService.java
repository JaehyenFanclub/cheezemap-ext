package org.example.schedule.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.jsonwebtoken.JwtException;
import java.time.DayOfWeek;
import java.time.LocalTime;
import java.time.format.TextStyle;
import java.util.*;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.example.autoPlace.Service.AutoPlaceService;
import org.example.config.JwtTokenProvider;
import org.example.config.TokenBlacklist;
import org.example.group.entity.Group;
import org.example.group.repository.GroupRepository;
import org.example.place.domain.Place;
import org.example.place.repository.PlaceRepository;
import org.example.placeGroup.repository.PlaceGroupRepository;
import org.example.schedule.dto.ScheduleDtos.*;
import org.example.schedule.dto.TripTheme;
import org.example.schedule.entity.Schedule;
import org.example.schedule.entity.ScheduleItem;
import org.example.schedule.repository.ScheduleRepository;
import org.example.user.entity.User;
import org.example.user.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.DefaultTransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class ScheduleService {
    private final ScheduleRepository scheduleRepository;
    private final GroupRepository groupRepository;
    private final PlaceGroupRepository placeGroupRepository;
    private final PlaceRepository placeRepository;
    private final AutoPlaceService autoPlaceService;
    private final GeminiClient geminiClient;
    private final PlaceHoursClient placeHoursClient;
    private final TokenBlacklist tokenBlacklist;
    private final JwtTokenProvider jwtTokenProvider;
    private final UserRepository userRepository;
    private final PlatformTransactionManager txManager;
    private final ObjectMapper objectMapper = new ObjectMapper();

    @Transactional
    public ScheduleDetail suggest(String token, SuggestRequest req) {
        User user = findUserByToken(token);
        Group group = groupRepository.findById(req.groupId()).orElseThrow(() -> new IllegalArgumentException("존재하지 않는 그룹입니다."));
        if (!group.getUser().getId().equals(user.getId())) throw new IllegalArgumentException("본인 그룹만 사용할 수 있습니다.");
        Map<String, Place> places = new LinkedHashMap<>();
        List<ExcludedDto> ex = new ArrayList<>();
        placeGroupRepository.findByGroupId(group.getGroupId()).forEach(pg -> {
            Place p = pg.getPlace();
            if (p.getPlaceLatitude() != null && p.getPlaceLongitude() != null) places.put("g:" + p.getPlaceId(), p);
            else ex.add(new ExcludedDto(p.getPlaceId(), p.getPlaceName(), "좌표 없음"));
        });
        if (places.isEmpty()) throw new IllegalArgumentException("그룹에 좌표가 있는 장소가 없습니다.");

        Map<String, Set<DayOfWeek>> closed = new HashMap<>();
        Map<String, Map<DayOfWeek, String>> weekly = new HashMap<>();
        StringBuilder sb = new StringBuilder();
        places.forEach((id, p) -> {
            // DB에 있으면 그대로, 없으면 Google에서 받아 저장 (shortcut: 한 번 받으면 갱신 안 함, 영업시간 변경이 문제되면 저장 시각을 두고 주기적으로 다시 받기)
            Map<DayOfWeek, String> h = p.getOpeningHours() != null ? PlaceHoursClient.parse(p.getOpeningHours())
                    : p.getGooglePlaceId() == null ? null : placeHoursClient.weeklyHours(p.getGooglePlaceId());
            if (h != null && p.getOpeningHours() == null) p.updateOpeningHours(PlaceHoursClient.format(h)); // 일정 저장과 함께 커밋된다
            sb.append("- %s | %s | %s | %s,%s | 영업: %s\n".formatted(id, p.getPlaceName(), p.getPlaceCategory(),
                    p.getPlaceLatitude(), p.getPlaceLongitude(), useHours(id, h, closed, weekly, req)));
        });

        Set<String> allowed = new HashSet<>(places.keySet());
        TripTheme theme = req.theme();
        int stay = theme == null ? 60 : theme.stayMinutes; // 테마별 기본 체류 (프런트 기본값과 같다)
        Map<String, PlaceHoursClient.Candidate> cands = new LinkedHashMap<>();
        if (req.includeExtra()) {
            double lat = places.values().stream().mapToDouble(Place::getPlaceLatitude).average().orElse(0);
            double lng = places.values().stream().mapToDouble(Place::getPlaceLongitude).average().orElse(0);
            double far = places.values().stream().mapToDouble(p -> meters(lat, lng, p.getPlaceLatitude(), p.getPlaceLongitude())).max().orElse(0);
            Set<String> own = places.values().stream().map(Place::getGooglePlaceId).filter(Objects::nonNull).collect(Collectors.toSet());
            placeHoursClient.nearby(lat, lng, Math.max(1000, Math.min(10000, far)), theme == null ? TripTheme.DEFAULT_TYPES : theme.placeTypes).stream()
                    .filter(c -> !own.contains(c.googlePlaceId())).forEach(c -> cands.put("c:" + c.googlePlaceId(), c));
            allowed.addAll(cands.keySet());
        }

        String lang = "ko".equals(req.language()) || "en".equals(req.language()) ? req.language() : "ja";
        LocalTime depart = req.departTime() == null ? LocalTime.of(9, 0) : req.departTime();
        StringBuilder p = new StringBuilder("여행 일정을 만들어줘. 날짜:\n");
        for (int i = 0; i < req.days(); i++) {
            var d = req.startDate().plusDays(i);
            p.append("%d일차: %s(%s)\n".formatted(i + 1, d, d.getDayOfWeek().getDisplayName(TextStyle.SHORT, Locale.KOREAN)));
        }
        boolean lodging = req.lodgingLat() != null && req.lodgingLng() != null;
        p.append("출발 시간: ").append(depart).append("\n");
        if (lodging) p.append("숙소: %s | %s,%s (매일 숙소에서 출발해 숙소로 돌아온다. 하루 첫 장소는 숙소에서 가까운 곳부터, 마지막 장소는 숙소로 돌아가기 쉬운 곳으로)\n"
                .formatted(req.lodgingName(), req.lodgingLat(), req.lodgingLng()));
        p.append("장소(id | 이름 | 카테고리 | 좌표 | 날짜별 영업시간):\n").append(sb);
        if (!cands.isEmpty()) {
            p.append("추가 후보(id | 이름 | 종류 | 좌표 | 날짜별 영업시간):\n");
            cands.forEach((id, c) -> p.append("- %s | %s | %s | %s,%s | 영업: %s\n".formatted(id, c.name(), c.type(), c.lat(), c.lng(),
                    useHours(id, c.hours(), closed, weekly, req))));
        }
        // AI는 좌표로 거리를 계산하는 데 약하다: 서버가 이동 분을 표로 계산해 넘기고 AI는 비교만 한다
        Map<String, double[]> coords = new LinkedHashMap<>();
        places.forEach((id, pl) -> coords.put(id, new double[]{pl.getPlaceLatitude(), pl.getPlaceLongitude()}));
        cands.forEach((id, c) -> coords.put(id, new double[]{c.lat(), c.lng()}));
        double[] home = lodging ? new double[]{req.lodgingLat(), req.lodgingLng()} : null;
        Map<String, double[]> points = new LinkedHashMap<>(coords);
        if (home != null) points.put("H", home);
        p.append("이동 시간(분) 표%s:\n".formatted(home != null ? ", H는 숙소" : ""));
        points.forEach((from, a) -> p.append(from).append(" → ").append(points.entrySet().stream().filter(e -> !e.getKey().equals(from))
                .map(e -> e.getKey() + " " + RouteOptimizer.minutes(a, e.getValue())).collect(Collectors.joining(", "))).append("\n"));
        p.append("""
                규칙: 휴무인 날엔 배정 금지. 이동 분은 반드시 위 표의 값을 쓰고(travelMinutes·returnMinutes도 표 값), 장소마다 약 %d분 머문다.
                출발 시간에 이동 분과 체류를 더해 도착 시각을 계산하고, 문 열기 전에 도착하면 열 때까지 기다린다(기다림이 짧은 순서가 좋다).
                마감 전에 다 볼 수 있도록 날짜와 순서를 정해라(일찍 닫는 곳은 앞쪽, 늦게 여는 곳은 뒤쪽).
                영업시간 안에 넣을 날이 없으면 excluded에 id와 reason. 영업시간이 '알 수 없음'이면 빼지 말고, 카테고리상 일반적인 영업 시간대(음식점은 점심·저녁 무렵, 관광지는 낮)에 배정하라.
                멀다는 이유로 빼지 말고, 하루에 다 못 넣을 때만 excluded에 넣어라.
                출발 시간부터 저녁까지 무리 없게. 표에서 서로 가까운 장소끼리 같은 날로 묶고, 같은 날은 되돌아가지 않도록 이동 분 합이 가장 작은 순서로.
                추가 후보가 있으면 사용자가 새 장소 추천을 원한 것이므로, 날마다 그날 동선 근처의 후보를 1~2개 꼭 넣어라(점심·저녁 무렵엔 음식점·카페 우선).
                travelNote/reason은 %s로 작성. days는 %d개의 배열, 각 항목은 id, travelMinutes(이전 장소에서 이동 분, %s), travelNote.
                """.formatted(stay, lang, req.days(), lodging ? "하루 첫 장소는 숙소에서 이동 분" : "하루 첫 장소는 0"));
        if (theme != null) p.append(theme.prompt());
        if (lodging) p.append("returnMinutes는 days와 같은 길이로, 날마다 마지막 장소에서 숙소로 돌아가는 이동 분.\n");

        var ai = geminiClient.generate(p.toString());
        List<List<ScheduleValidator.Slot>> days = new ArrayList<>(ai.days().subList(0, Math.min(req.days(), ai.days().size())));
        while (days.size() < req.days()) days.add(List.of());
        var plan = ScheduleValidator.validate(new ScheduleValidator.Plan(days, ai.excluded()), req.startDate(), allowed, places.keySet(), closed);

        // 서버는 안전장치: 위반이 줄거나 거리가 10% 넘게 줄 때만 AI 순서를 바꾼다
        List<List<ScheduleValidator.Slot>> ordered = new ArrayList<>();
        List<Integer> back = new ArrayList<>();
        for (int d = 0; d < plan.days().size(); d++) {
            DayOfWeek dow = req.startDate().plusDays(d).getDayOfWeek();
            Map<String, String> dayHours = new HashMap<>();
            weekly.forEach((id, h) -> dayHours.put(id, h.get(dow)));
            var r = RouteOptimizer.reorder(plan.days().get(d), coords, home, depart, dayHours, stay);
            ordered.add(r.slots());
            back.add(r.returnMinutes() != null ? r.returnMinutes() : d < ai.returnMinutes().size() ? ai.returnMinutes().get(d) : null);
        }

        plan.excluded().stream().filter(e -> places.containsKey(e.id())).forEach(e -> ex.add(
                new ExcludedDto(places.get(e.id()).getPlaceId(), places.get(e.id()).getPlaceName(), e.reason())));
        String note;
        try {
            note = objectMapper.writeValueAsString(ex);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
        Schedule schedule = Schedule.builder().user(user).groupId(group.getGroupId()).title(req.title() == null || req.title().isBlank() ? group.getGroupName() : req.title().trim())
                .startDate(req.startDate()).days(req.days()).departTime(depart).excludedNote(note)
                .lodgingName(lodging ? req.lodgingName() : null).lodgingLat(lodging ? req.lodgingLat() : null).lodgingLng(lodging ? req.lodgingLng() : null)
                .returnMinutes(lodging ? back.stream().map(n -> n == null ? "" : String.valueOf(n)).collect(Collectors.joining(",")) : null).theme(theme).build();
        for (int d = 0; d < ordered.size(); d++) {
            int order = 0;
            for (var s : ordered.get(d)) {
                Place place = places.get(s.id());
                if (place == null) {
                    String gid = s.id().substring(2);
                    try { // REQUIRES_NEW: 후보 조회 실패가 바깥 트랜잭션을 rollback-only로 만들지 않게
                        place = new TransactionTemplate(txManager, new DefaultTransactionDefinition(TransactionDefinition.PROPAGATION_REQUIRES_NEW))
                                .execute(st -> {
                                    Place saved = placeRepository.findById(autoPlaceService.getOrFetchPlace(gid).getPlaceId()).orElse(null);
                                    var ch = cands.get(s.id()).hours(); // 주변 검색에서 받은 영업시간도 같이 저장
                                    if (saved != null && saved.getOpeningHours() == null && ch != null) saved.updateOpeningHours(PlaceHoursClient.format(ch));
                                    return saved;
                                });
                    } catch (RuntimeException e) { /* 실패한 후보는 버림 */ }
                }
                if (place == null) continue;
                schedule.getItems().add(ScheduleItem.builder().schedule(schedule).dayIndex(d + 1).orderIndex(++order)
                        .place(place).travelMinutes(s.travelMinutes()).travelNote(s.travelNote()).build());
            }
        }
        return detail(scheduleRepository.save(schedule));
    }

    @Transactional(readOnly = true)
    public List<ScheduleSummary> list(String token) {
        return scheduleRepository.findByUserOrderByCreatedAtDesc(findUserByToken(token)).stream()
                .map(s -> new ScheduleSummary(s.getScheduleId(), s.getTitle(), s.getStartDate(), s.getDays(), s.getCreatedAt())).toList();
    }

    @Transactional(readOnly = true)
    public ScheduleDetail detail(String token, Long id) {
        User user = findUserByToken(token);
        Schedule s = scheduleRepository.findById(id).orElseThrow(() -> new IllegalArgumentException("존재하지 않는 일정입니다."));
        if (!s.getUser().getId().equals(user.getId())) throw new IllegalArgumentException("본인 일정만 볼 수 있습니다.");
        return detail(s);
    }

    @Transactional
    public void delete(String token, Long id) {
        User user = findUserByToken(token);
        Schedule s = scheduleRepository.findById(id).orElseThrow(() -> new IllegalArgumentException("존재하지 않는 일정입니다."));
        if (!s.getUser().getId().equals(user.getId())) throw new IllegalArgumentException("본인 일정만 삭제할 수 있습니다.");
        scheduleRepository.delete(s);
    }

    private ScheduleDetail detail(Schedule s) {
        List<List<ItemDto>> plan = new ArrayList<>();
        for (int i = 0; i < s.getDays(); i++) plan.add(new ArrayList<>());
        for (ScheduleItem it : s.getItems()) {
            Place p = it.getPlace();
            plan.get(it.getDayIndex() - 1).add(new ItemDto(p.getPlaceId(), p.getPlaceName(), p.getPlaceLatitude(), p.getPlaceLongitude(),
                    it.getOrderIndex(), it.getTravelMinutes(), it.getTravelNote(), p.getOpeningHours() == null ? null // 그날 영업시간, 모르면 null
                    : PlaceHoursClient.parse(p.getOpeningHours()).getOrDefault(s.getStartDate().plusDays(it.getDayIndex() - 1).getDayOfWeek(), "휴무")));
        }
        List<ExcludedDto> ex = List.of();
        try {
            if (s.getExcludedNote() != null) ex = objectMapper.readValue(s.getExcludedNote(), new TypeReference<>() {});
        } catch (JsonProcessingException ignored) { /* 깨진 메모는 빈 목록 */ }
        return new ScheduleDetail(s.getScheduleId(), s.getTitle(), s.getStartDate(), s.getDays(), s.getDepartTime(), plan, ex,
                s.getLodgingName(), s.getLodgingLat(), s.getLodgingLng(),
                s.getReturnMinutes() == null || s.getReturnMinutes().isBlank() ? List.of()
                        : Arrays.stream(s.getReturnMinutes().split(",", -1)).map(x -> x.isBlank() ? null : Integer.valueOf(x)).toList(), s.getTheme());
    }

    /** 영업시간을 휴무 검증·순서 정렬용 맵에 넣고, 프롬프트용 "1일차 10:00-18:00 / 2일차 휴무"를 돌려준다. */
    private static String useHours(String id, Map<DayOfWeek, String> h, Map<String, Set<DayOfWeek>> closed,
                                   Map<String, Map<DayOfWeek, String>> weekly, SuggestRequest req) {
        if (h == null) return "알 수 없음";
        Set<DayOfWeek> c = EnumSet.allOf(DayOfWeek.class);
        c.removeAll(h.keySet());
        closed.put(id, c);
        weekly.put(id, h);
        return java.util.stream.IntStream.range(0, req.days())
                .mapToObj(i -> (i + 1) + "일차 " + h.getOrDefault(req.startDate().plusDays(i).getDayOfWeek(), "휴무"))
                .collect(Collectors.joining(" / "));
    }

    static double meters(double lat1, double lng1, double lat2, double lng2) {
        double x = Math.toRadians(lng2 - lng1) * Math.cos(Math.toRadians((lat1 + lat2) / 2));
        return 6371000 * Math.hypot(x, Math.toRadians(lat2 - lat1));
    }

    private User findUserByToken(String token) {
        if (token == null || token.isBlank()) throw new IllegalArgumentException("토큰은 필수입니다.");
        if (tokenBlacklist.contains(token)) throw new IllegalArgumentException("이미 로그아웃된 토큰입니다.");
        try {
            if (!jwtTokenProvider.validateToken(token)) throw new IllegalArgumentException("유효하지 않은 토큰입니다.");
            return userRepository.findById(Long.valueOf(jwtTokenProvider.getSubject(token)))
                    .orElseThrow(() -> new IllegalArgumentException("사용자를 찾을 수 없습니다."));
        } catch (JwtException | NumberFormatException ex) {
            throw new IllegalArgumentException("유효하지 않은 토큰입니다.");
        }
    }
}
