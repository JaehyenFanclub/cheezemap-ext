package org.example.schedule.service;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

public class ScheduleValidator {
    public record Slot(String id, Integer travelMinutes, String travelNote) {}
    public record Excluded(String id, String reason) {}
    // returnMinutes: 날마다 마지막 장소에서 숙소로 돌아가는 분 (숙소가 없으면 비어 있다)
    public record Plan(List<List<Slot>> days, List<Excluded> excluded, List<Integer> returnMinutes) {
        public Plan {
            days = days == null ? List.of() : days;
            excluded = excluded == null ? List.of() : excluded;
            returnMinutes = returnMinutes == null ? List.of() : returnMinutes;
        }

        public Plan(List<List<Slot>> days, List<Excluded> excluded) {
            this(days, excluded, null);
        }
    }

    public static Plan validate(Plan ai, LocalDate startDate, Set<String> allowedIds, Set<String> groupIds,
                                Map<String, Set<DayOfWeek>> closedDays) {
        Set<String> used = new HashSet<>();
        Map<String, String> closedHits = new LinkedHashMap<>();
        List<List<Slot>> days = new ArrayList<>();
        for (int i = 0; i < ai.days().size(); i++) {
            DayOfWeek dow = startDate.plusDays(i).getDayOfWeek();
            List<Slot> day = new ArrayList<>();
            for (Slot s : ai.days().get(i) == null ? List.<Slot>of() : ai.days().get(i)) {
                if (s == null || s.id() == null || !allowedIds.contains(s.id()) || used.contains(s.id())) continue;
                Set<DayOfWeek> closed = closedDays.get(s.id());
                if (closed != null && closed.contains(dow)) {
                    closedHits.putIfAbsent(s.id(), "휴무일");
                    continue;
                }
                used.add(s.id());
                day.add(s);
            }
            days.add(day);
        }
        closedHits.keySet().removeAll(used);
        List<Excluded> excluded = new ArrayList<>();
        closedHits.forEach((id, r) -> excluded.add(new Excluded(id, r)));
        for (String id : groupIds) {
            if (used.contains(id) || closedHits.containsKey(id)) continue;
            String reason = ai.excluded().stream().filter(e -> e != null && id.equals(e.id())).map(Excluded::reason)
                    .filter(r -> r != null && !r.isBlank()).findFirst().orElse("일정에 포함되지 않음");
            excluded.add(new Excluded(id, reason));
        }
        return new Plan(days, excluded);
    }
}
