package org.example.schedule.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.example.schedule.service.ScheduleValidator.Excluded;
import org.example.schedule.service.ScheduleValidator.Plan;
import org.example.schedule.service.ScheduleValidator.Slot;
import org.junit.jupiter.api.Test;

class ScheduleValidatorTest {
    LocalDate mon = LocalDate.of(2026, 12, 7); // 월요일

    @Test void 허용외_중복_휴무_제거하고_누락은_excluded() {
        var ai = new Plan(List.of(
                List.of(new Slot("g:1", null, null), new Slot("x:9", 5, "도보"), new Slot("g:1", 3, "도보")),
                List.of(new Slot("g:2", null, null))),          // 화요일
                List.of());
        var out = ScheduleValidator.validate(ai, mon,
                Set.of("g:1", "g:2", "g:3"), Set.of("g:1", "g:2", "g:3"),
                Map.of("g:2", Set.of(DayOfWeek.TUESDAY)));
        assertThat(out.days().get(0)).extracting(Slot::id).containsExactly("g:1");
        assertThat(out.days().get(1)).isEmpty();
        assertThat(out.excluded()).extracting(Excluded::id, Excluded::reason)
                .containsExactlyInAnyOrder(tuple("g:2", "휴무일"), tuple("g:3", "일정에 포함되지 않음"));
    }

    @Test void 영업시간_모르면_통과_AI사유_유지() {
        var ai = new Plan(List.of(List.of(new Slot("g:1", null, null))), List.of(new Excluded("g:2", "동선이 멂")));
        var out = ScheduleValidator.validate(ai, mon, Set.of("g:1", "g:2"), Set.of("g:1", "g:2"), new HashMap<>());
        assertThat(out.days().get(0)).extracting(Slot::id).containsExactly("g:1");
        assertThat(out.excluded()).containsExactly(new Excluded("g:2", "동선이 멂"));
    }

    @Test void 휴무로_빠졌다가_다른날_배정되면_excluded_아님() {
        var ai = new Plan(List.of(List.of(new Slot("g:1", null, null)), List.of(new Slot("g:1", null, null))), List.of());
        var out = ScheduleValidator.validate(ai, mon, Set.of("g:1"), Set.of("g:1"), Map.of("g:1", Set.of(DayOfWeek.MONDAY)));
        assertThat(out.days().get(0)).isEmpty();
        assertThat(out.days().get(1)).extracting(Slot::id).containsExactly("g:1");
        assertThat(out.excluded()).isEmpty();
    }

    @Test void null_입력에도_예외없음() {
        var days = new java.util.ArrayList<List<Slot>>();
        days.add(null);
        days.add(java.util.Arrays.asList(null, new Slot(null, 1, "x")));
        var out = ScheduleValidator.validate(new Plan(days, null), mon, Set.of("g:1"), Set.of("g:1"), Map.of());
        assertThat(out.excluded()).containsExactly(new Excluded("g:1", "일정에 포함되지 않음"));
        assertThat(ScheduleValidator.validate(new Plan(null, null), mon, Set.of("g:1"), Set.of("g:1"), Map.of()).excluded()).hasSize(1);
    }
}
