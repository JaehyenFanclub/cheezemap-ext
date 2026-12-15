package org.example.schedule.service;

import static org.junit.jupiter.api.Assertions.*;

import java.time.LocalTime;
import java.util.List;
import java.util.Map;
import org.example.schedule.service.ScheduleValidator.Slot;
import org.junit.jupiter.api.Test;

class RouteOptimizerTest {
    // 같은 위도에서 경도 0.01 ≈ 900m 간격
    Map<String, double[]> coords = Map.of(
            "a", new double[]{35.68, 139.70}, "b", new double[]{35.68, 139.72}, "c", new double[]{35.68, 139.71});
    List<Slot> zigzag = List.of(new Slot("a", 0, "x"), new Slot("b", 30, "y"), new Slot("c", 20, "z"));

    @Test
    void 되돌아가는_순서를_펴고_이동분을_다시_계산한다() {
        var r = RouteOptimizer.reorder(zigzag, coords, null, LocalTime.of(9, 0), Map.of(), 60);
        assertEquals(List.of("a", "c", "b"), r.slots().stream().map(Slot::id).toList());
        assertEquals(0, r.slots().get(0).travelMinutes());
        assertNull(r.slots().get(1).travelNote());
        assertNull(r.returnMinutes()); // 숙소 없음
    }

    @Test
    void 문_열기_전_도착은_대기라_위반이_아니다() {
        // c는 11시부터: 펴면 10:15 도착 → 11:00까지 대기. 위반이 아니니 짧은 순서로 바꾼다
        var r = RouteOptimizer.reorder(zigzag, coords, null, LocalTime.of(9, 0), Map.of("c", "11:00-20:00"), 60);
        assertEquals(List.of("a", "c", "b"), r.slots().stream().map(Slot::id).toList());
    }

    @Test
    void 영업시간이_우선이라_더_어기는_순서는_고르지_않는다() {
        // c는 9~10시만: 맨 앞이어야 한다. 더 짧은 순서들은 c를 뒤로 보내 위반이 생긴다
        var day = List.of(new Slot("c", 0, "x"), new Slot("a", 15, "y"), new Slot("b", 20, "z"));
        assertSame(day, RouteOptimizer.reorder(day, coords, null, LocalTime.of(9, 0), Map.of("c", "09:00-10:00"), 60).slots());
    }

    @Test
    void 거리가_10퍼센트_넘게_줄지_않으면_AI_순서를_둔다() {
        // a → b(0.10) → c(0.095): 최단(a→c→b)보다 약 5% 길 뿐
        var far = Map.of("a", new double[]{35.68, 139.70}, "b", new double[]{35.68, 139.80}, "c", new double[]{35.68, 139.795});
        var day = List.of(new Slot("a", 0, "x"), new Slot("b", 30, "y"), new Slot("c", 5, "z"));
        assertSame(day, RouteOptimizer.reorder(day, far, null, LocalTime.of(9, 0), Map.of(), 60).slots());
    }

    @Test
    void 숙소가_있으면_복귀_분도_준다() {
        // 숙소(139.69) → b → a → c → 숙소는 되돌아감. 펴면 가까운 a부터 간다
        var day = List.of(new Slot("b", 30, "y"), new Slot("a", 20, "x"), new Slot("c", 20, "z"));
        var r = RouteOptimizer.reorder(day, coords, new double[]{35.68, 139.69}, LocalTime.of(9, 0), Map.of(), 60);
        assertEquals("a", r.slots().get(0).id());
        assertTrue(r.returnMinutes() > 0);
    }

    @Test
    void 영업구간_시작시각() {
        assertEquals(615, RouteOptimizer.start("10:00-18:00", 615, 60));
        assertEquals(660, RouteOptimizer.start("11:00-21:00", 615, 60)); // 11시까지 대기
        assertEquals(-1, RouteOptimizer.start("10:00-18:00", 17 * 60 + 30, 60)); // 60분 못 머묾
        assertEquals(17 * 60, RouteOptimizer.start("11:00-14:30, 17:00-22:00", 14 * 60, 60)); // 저녁 영업까지 대기
        assertEquals(23 * 60, RouteOptimizer.start("18:00-02:00", 23 * 60, 60)); // 자정 넘김
        assertEquals(5, RouteOptimizer.start(null, 5, 60));
        assertEquals(5, RouteOptimizer.start("24시간", 5, 60));
    }
}
