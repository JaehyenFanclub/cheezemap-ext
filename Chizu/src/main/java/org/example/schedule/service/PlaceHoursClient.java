package org.example.schedule.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.DayOfWeek;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

@Service
public class PlaceHoursClient {

    // hours: 요일별 영업시간, 모르면 null (주변 검색 한 번에 같이 받는다)
    public record Candidate(String googlePlaceId, String name, String type, double lat, double lng, Map<DayOfWeek, String> hours) {}

    private static final String BASE = "https://places.googleapis.com/v1/places";

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper = new ObjectMapper();
    // 영업시간은 자주 안 바뀌고 Places 일일 한도가 작아서 성공한 결과만 메모리에 둔다 (shortcut: 재시작 시 비워짐, 필요해지면 DB 캐시)
    private final Map<String, Map<DayOfWeek, String>> hoursCache = new ConcurrentHashMap<>();

    @Value("${google.api.key:}")
    private String apiKey;

    // 생성자가 둘이면 Spring은 인자 없는 생성자를 쓴다 (RestTemplate 받는 쪽은 테스트용)
    public PlaceHoursClient() {
        this(new RestTemplate());
    }

    PlaceHoursClient(RestTemplate restTemplate) {
        this.restTemplate = restTemplate;
    }

    private HttpHeaders headers(String mask) {
        HttpHeaders h = new HttpHeaders();
        h.set("X-Goog-Api-Key", apiKey);
        h.set("X-Goog-FieldMask", mask);
        return h;
    }

    /** DB 저장용: {월=10:00-18:00} -> "1=10:00-18:00" (요일은 "|"로 구분) */
    public static String format(Map<DayOfWeek, String> hours) {
        return hours.entrySet().stream().map(e -> e.getKey().getValue() + "=" + e.getValue()).collect(java.util.stream.Collectors.joining("|"));
    }

    public static Map<DayOfWeek, String> parse(String stored) {
        Map<DayOfWeek, String> hours = new EnumMap<>(DayOfWeek.class);
        for (String part : stored.split("\\|")) {
            if (part.isBlank()) continue;
            String[] kv = part.split("=", 2);
            hours.put(DayOfWeek.of(Integer.parseInt(kv[0])), kv[1]);
        }
        return hours;
    }

    /** 휴무 요일. 영업시간 정보가 없거나 오류면 null. */
    public Set<DayOfWeek> closedDays(String googlePlaceId) {
        Map<DayOfWeek, String> hours = weeklyHours(googlePlaceId);
        if (hours == null) return null;
        Set<DayOfWeek> closed = EnumSet.allOf(DayOfWeek.class);
        closed.removeAll(hours.keySet());
        return closed;
    }

    /** 요일별 영업시간("10:00-18:00", 여러 구간은 ", "로). 없는 요일은 휴무. 정보가 없거나 오류면 null. */
    public Map<DayOfWeek, String> weeklyHours(String googlePlaceId) {
        Map<DayOfWeek, String> cached = hoursCache.get(googlePlaceId);
        if (cached != null) return cached;
        Map<DayOfWeek, String> fetched = fetchHours(googlePlaceId);
        if (fetched != null) hoursCache.put(googlePlaceId, fetched);
        return fetched;
    }

    private Map<DayOfWeek, String> fetchHours(String googlePlaceId) {
        try {
            return hoursOf(objectMapper.readTree(restTemplate.exchange(BASE + "/" + googlePlaceId, org.springframework.http.HttpMethod.GET,
                    new HttpEntity<>(headers("regularOpeningHours")), String.class).getBody()).path("regularOpeningHours"));
        } catch (Exception e) {
            return null;
        }
    }

    /** Google regularOpeningHours JSON -> 요일별 영업시간. 정보가 없으면 null. */
    public static Map<DayOfWeek, String> hoursOf(JsonNode regularOpeningHours) {
        if (regularOpeningHours == null) return null;
        JsonNode periods = regularOpeningHours.path("periods");
        if (!periods.isArray() || periods.isEmpty()) return null;
        Map<DayOfWeek, String> hours = new EnumMap<>(DayOfWeek.class);
        if (periods.size() == 1 && periods.get(0).path("close").isMissingNode()) {
            for (DayOfWeek d : DayOfWeek.values()) hours.put(d, "24시간");
            return hours;
        }
        periods.forEach(p -> hours.merge(DayOfWeek.of((p.path("open").path("day").asInt() + 6) % 7 + 1),
                time(p.path("open")) + "-" + time(p.path("close")), (a, b) -> a + ", " + b));
        return hours;
    }

    private static String time(JsonNode t) {
        return "%02d:%02d".formatted(t.path("hour").asInt(), t.path("minute").asInt());
    }

    public List<Candidate> nearby(double lat, double lng, double radiusMeters, List<String> types) {
        Map<String, Object> body = Map.of(
                "includedTypes", types,
                "maxResultCount", 20,
                "languageCode", "ja",
                "locationRestriction", Map.of("circle", Map.of(
                        "center", Map.of("latitude", lat, "longitude", lng), "radius", radiusMeters)));
        try {
            JsonNode places = objectMapper.readTree(restTemplate.postForObject(BASE + ":searchNearby",
                    new HttpEntity<>(body, headers("places.id,places.displayName,places.types,places.location,places.regularOpeningHours")), String.class)).path("places");
            List<Candidate> out = new ArrayList<>();
            places.forEach(p -> out.add(new Candidate(p.path("id").asText(), p.path("displayName").path("text").asText(),
                    p.path("types").path(0).asText(), p.path("location").path("latitude").asDouble(), p.path("location").path("longitude").asDouble(), hoursOf(p.path("regularOpeningHours")))));
            return out;
        } catch (Exception e) {
            return List.of();
        }
    }
}
