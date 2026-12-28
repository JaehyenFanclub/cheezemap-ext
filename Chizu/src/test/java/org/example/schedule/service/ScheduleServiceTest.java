package org.example.schedule.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyDouble;
import static org.mockito.Mockito.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.example.config.JwtTokenProvider;
import org.example.config.TokenBlacklist;
import org.example.group.entity.Group;
import org.example.group.repository.GroupRepository;
import org.example.place.domain.Place;
import org.example.place.repository.PlaceRepository;
import org.example.placeGroup.entity.PlaceGroup;
import org.example.placeGroup.repository.PlaceGroupRepository;
import org.example.autoPlace.Service.AutoPlaceService;
import org.example.schedule.dto.ScheduleDtos.SuggestRequest;
import org.example.schedule.entity.Schedule;
import org.example.schedule.repository.ScheduleRepository;
import org.example.user.entity.User;
import org.example.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class ScheduleServiceTest {
    ScheduleRepository scheduleRepo = mock(ScheduleRepository.class);
    GroupRepository groupRepo = mock(GroupRepository.class);
    PlaceGroupRepository pgRepo = mock(PlaceGroupRepository.class);
    PlaceRepository placeRepo = mock(PlaceRepository.class);
    AutoPlaceService autoPlace = mock(AutoPlaceService.class);
    GeminiClient gemini = mock(GeminiClient.class);
    PlaceHoursClient hours = mock(PlaceHoursClient.class);
    UserRepository userRepo = mock(UserRepository.class);
    JwtTokenProvider jwt = mock(JwtTokenProvider.class);
    ScheduleService service = new ScheduleService(scheduleRepo, groupRepo, pgRepo, placeRepo, autoPlace, gemini, hours,
            mock(TokenBlacklist.class), jwt, userRepo, mock(org.springframework.transaction.PlatformTransactionManager.class));
    User me = mock(User.class), other = mock(User.class);

    @BeforeEach
    void setUp() {
        when(me.getId()).thenReturn(1L);
        when(other.getId()).thenReturn(2L);
        when(jwt.validateToken("t")).thenReturn(true);
        when(jwt.getSubject("t")).thenReturn("1");
        when(userRepo.findById(1L)).thenReturn(Optional.of(me));
    }

    Group group(User owner) {
        return Group.builder().groupId(1L).groupName("g").user(owner).build();
    }

    Place place(long id, Double lat) {
        return Place.builder().placeId(id).placeName("p" + id).placeLatitude(lat).placeLongitude(lat == null ? null : 127.0).build();
    }

    PlaceGroup pg(Place p) {
        return PlaceGroup.builder().place(p).build();
    }

    SuggestRequest req() {
        return new SuggestRequest(1L, LocalDate.of(2026, 12, 7), 2, null, false, null, null, null, null, null, null);
    }

    @Test
    void 남의_그룹이면_거부() {
        when(groupRepo.findById(1L)).thenReturn(Optional.of(group(other)));
        var e = assertThrows(IllegalArgumentException.class, () -> service.suggest("t", req()));
        assertEquals("본인 그룹만 사용할 수 있습니다.", e.getMessage());
        verifyNoInteractions(gemini);
    }

    @Test
    void 좌표있는_장소가_없으면_거부() {
        when(groupRepo.findById(1L)).thenReturn(Optional.of(group(me)));
        when(pgRepo.findByGroupId(1L)).thenReturn(List.of(pg(place(1, null))));
        var e = assertThrows(IllegalArgumentException.class, () -> service.suggest("t", req()));
        assertEquals("그룹에 좌표가 있는 장소가 없습니다.", e.getMessage());
    }

    @Test
    void 남의_일정_삭제_거부() {
        when(scheduleRepo.findById(5L)).thenReturn(Optional.of(Schedule.builder().user(other).build()));
        var e = assertThrows(IllegalArgumentException.class, () -> service.delete("t", 5L));
        assertEquals("본인 일정만 삭제할 수 있습니다.", e.getMessage());
        verify(scheduleRepo, never()).delete(any());
    }

    @Test
    void 제안_결과를_저장한다() {
        when(groupRepo.findById(1L)).thenReturn(Optional.of(group(me)));
        when(pgRepo.findByGroupId(1L)).thenReturn(List.of(pg(place(1, 37.5)), pg(place(2, 37.6))));
        when(gemini.generate(any())).thenReturn(new ScheduleValidator.Plan(List.of(
                List.of(new ScheduleValidator.Slot("g:1", null, null)),
                List.of(new ScheduleValidator.Slot("g:2", 15, "x"))), null));
        when(scheduleRepo.save(any())).thenAnswer(i -> i.getArgument(0));
        var d = service.suggest("t", req());
        var c = ArgumentCaptor.forClass(Schedule.class);
        verify(scheduleRepo).save(c.capture());
        var items = c.getValue().getItems();
        assertEquals(2, items.size());
        assertEquals(1, items.get(0).getDayIndex());
        assertEquals(2, items.get(1).getDayIndex());
        assertEquals(2, d.plan().size());
    }

    @Test
    void 숙소를_프롬프트에_넣고_저장한다() {
        when(groupRepo.findById(1L)).thenReturn(Optional.of(group(me)));
        Place hotelPlace = Place.builder().placeId(1L).placeName("p1").placeLatitude(37.5).placeLongitude(127.0).googlePlaceId("gp1").build();
        when(pgRepo.findByGroupId(1L)).thenReturn(List.of(pg(hotelPlace)));
        when(hours.weeklyHours("gp1")).thenReturn(java.util.Map.of(java.time.DayOfWeek.MONDAY, "10:00-18:00"));
        when(gemini.generate(any())).thenReturn(new ScheduleValidator.Plan(List.of(List.of(new ScheduleValidator.Slot("g:1", 20, null))), null, List.of(25)));
        when(scheduleRepo.save(any())).thenAnswer(i -> i.getArgument(0));
        var d = service.suggest("t", new SuggestRequest(1L, LocalDate.of(2026, 12, 7), 1, null, false, "ko", "호텔", 35.6, 139.7, " 도쿄 여행 ", null));
        var prompt = ArgumentCaptor.forClass(String.class);
        verify(gemini).generate(prompt.capture());
        assertTrue(prompt.getValue().contains("숙소: 호텔 | 35.6,139.7"));
        assertTrue(prompt.getValue().contains("영업: 1일차 10:00-18:00")); // 2026-12-07은 월요일
        assertTrue(prompt.getValue().contains("H → g:1 ")); // 숙소에서 장소까지 이동 분 표
        assertEquals("호텔", d.lodgingName());
        assertEquals("도쿄 여행", d.title());
        assertEquals(139.7, d.lodgingLng());
        assertEquals(List.of(25), d.returnMinutes());
        assertEquals("1=10:00-18:00", hotelPlace.getOpeningHours()); // 받아온 영업시간을 저장
        assertEquals("10:00-18:00", d.plan().get(0).get(0).openingHours());
    }

    @Test
    void DB에_영업시간이_있으면_Google을_부르지_않는다() {
        when(groupRepo.findById(1L)).thenReturn(Optional.of(group(me)));
        Place p = Place.builder().placeId(1L).placeName("p1").placeLatitude(37.5).placeLongitude(127.0).googlePlaceId("gp1").openingHours("2=11:00-21:00").build();
        when(pgRepo.findByGroupId(1L)).thenReturn(List.of(pg(p)));
        when(gemini.generate(any())).thenReturn(new ScheduleValidator.Plan(List.of(List.of(new ScheduleValidator.Slot("g:1", 0, null))), null));
        when(scheduleRepo.save(any())).thenAnswer(i -> i.getArgument(0));
        var d = service.suggest("t", req()); // 12-07 월, 12-08 화
        var prompt = ArgumentCaptor.forClass(String.class);
        verify(gemini).generate(prompt.capture());
        assertTrue(prompt.getValue().contains("영업: 1일차 휴무 / 2일차 11:00-21:00"));
        verify(hours, never()).weeklyHours(any());
        assertTrue(d.plan().get(0).isEmpty()); // 월요일 휴무라 배정에서 빠짐
    }

    @Test
    void 후보_조회가_실패해도_나머지를_저장한다() {
        when(groupRepo.findById(1L)).thenReturn(Optional.of(group(me)));
        when(pgRepo.findByGroupId(1L)).thenReturn(List.of(pg(place(1, 37.5)), pg(place(3, null))));
        when(hours.nearby(anyDouble(), anyDouble(), anyDouble(), any())).thenReturn(List.of(new PlaceHoursClient.Candidate("x", "n", "t", 37.5, 127.0, java.util.Map.of(java.time.DayOfWeek.TUESDAY, "11:00-21:00"))));
        when(gemini.generate(any())).thenReturn(new ScheduleValidator.Plan(List.of(
                List.of(new ScheduleValidator.Slot("g:1", null, null), new ScheduleValidator.Slot("c:x", null, null)), List.of()), null));
        when(autoPlace.getOrFetchPlace("x")).thenThrow(new IllegalArgumentException("fail"));
        when(scheduleRepo.save(any())).thenAnswer(i -> i.getArgument(0));
        var d = service.suggest("t", new SuggestRequest(1L, LocalDate.of(2026, 12, 7), 2, null, true, "ko", null, null, null, null, org.example.schedule.dto.TripTheme.FAMILY));
        assertEquals(1, d.plan().get(0).size());
        assertEquals("좌표 없음", d.excluded().get(0).reason());
        var prompt = ArgumentCaptor.forClass(String.class);
        verify(gemini).generate(prompt.capture());
        assertTrue(prompt.getValue().contains("c:x | n | t | 37.5,127.0 | 영업: 1일차 휴무 / 2일차 11:00-21:00"));
        verify(autoPlace, never()).getOrFetchPlace("x"); // 월요일 휴무라 검증에서 빠짐
        // 가족 테마: 후보 종류·체류·규칙이 테마 값으로 들어가고 일정에 테마가 남는다
        verify(hours).nearby(anyDouble(), anyDouble(), anyDouble(), org.mockito.ArgumentMatchers.eq(org.example.schedule.dto.TripTheme.FAMILY.placeTypes));
        assertTrue(prompt.getValue().contains("약 90분 머문다"));
        assertTrue(prompt.getValue().contains("여행 테마: 가족여행(아이 동반)\n- 하루 최대 5곳, 19:00 전에"));
        assertEquals(org.example.schedule.dto.TripTheme.FAMILY, d.theme());
    }

    @Test
    void 고른_후보는_영업시간과_함께_저장한다() {
        when(groupRepo.findById(1L)).thenReturn(Optional.of(group(me)));
        when(pgRepo.findByGroupId(1L)).thenReturn(List.of(pg(place(1, 37.5))));
        when(hours.nearby(anyDouble(), anyDouble(), anyDouble(), any())).thenReturn(List.of(new PlaceHoursClient.Candidate("x", "n", "t", 37.5, 127.0, java.util.Map.of(java.time.DayOfWeek.TUESDAY, "11:00-21:00"))));
        when(gemini.generate(any())).thenReturn(new ScheduleValidator.Plan(List.of(List.of(), List.of(new ScheduleValidator.Slot("c:x", null, null))), null));
        var dto = mock(org.example.autoPlace.DTO.AutoPlaceResponseDto.class);
        when(dto.getPlaceId()).thenReturn(9L);
        when(autoPlace.getOrFetchPlace("x")).thenReturn(dto);
        Place cand = place(9, 37.5);
        when(placeRepo.findById(9L)).thenReturn(Optional.of(cand));
        when(scheduleRepo.save(any())).thenAnswer(i -> i.getArgument(0));
        service.suggest("t", new SuggestRequest(1L, LocalDate.of(2026, 12, 7), 2, null, true, "ko", null, null, null, null, null));
        assertEquals("2=11:00-21:00", cand.getOpeningHours());
    }
}
