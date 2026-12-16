package org.example.schedule.service;

import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import org.example.schedule.service.ScheduleValidator.Slot;

/** 하루 동선을 이동 거리가 짧은 순서로 다시 짠다. AI는 장소 묶기는 잘하지만 최단 순서 계산엔 약하다. */
public class RouteOptimizer {

    public record Result(List<Slot> slots, Integer returnMinutes) {}


    /**
     * AI 순서가 기본이고, 서버는 안전장치다. home(숙소)이 있으면 숙소→…→숙소 기준으로 2-opt(영업시간 위반 수 먼저, 그다음 거리).
     * 위반이 줄거나 거리가 10% 넘게 줄 때만 바꾸고, 아니면 AI 결과를 그대로 돌려준다(returnMinutes null).
     * 바꾸면 이동 분은 거리로 다시 계산하고 AI 메모는 지운다.
     */
    public static Result reorder(List<Slot> day, Map<String, double[]> coords, double[] home, LocalTime depart, Map<String, String> hours, int stay) {
        if (day.size() < 2 || !day.stream().allMatch(s -> coords.containsKey(s.id()))) return new Result(day, null);
        List<Slot> best = new ArrayList<>(day);
        for (boolean improved = true; improved; ) {
            improved = false;
            for (int i = 0; i < best.size() - 1; i++)
                for (int j = i + 1; j < best.size(); j++) {
                    List<Slot> next = new ArrayList<>(best);
                    Collections.reverse(next.subList(i, j + 1));
                    if (cost(next, coords, home, depart, hours, stay) < cost(best, coords, home, depart, hours, stay) - 1) {
                        best = next;
                        improved = true;
                    }
                }
        }
        int aiLate = late(day, coords, home, depart, hours, stay), bestLate = late(best, coords, home, depart, hours, stay);
        boolean better = bestLate < aiLate || (bestLate == aiLate && length(best, coords, home) < length(day, coords, home) * 0.9);
        if (!better) return new Result(day, null);
        List<Slot> out = new ArrayList<>();
        for (int i = 0; i < best.size(); i++) {
            double[] from = i == 0 ? home : coords.get(best.get(i - 1).id());
            out.add(new Slot(best.get(i).id(), from == null ? 0 : minutes(from, coords.get(best.get(i).id())), null));
        }
        return new Result(out, home == null ? null : minutes(coords.get(best.get(best.size() - 1).id()), home));
    }

    // 위반 하나는 1000km만큼 나쁘다: 거리보다 영업시간이 항상 우선
    private static double cost(List<Slot> order, Map<String, double[]> coords, double[] home, LocalTime depart, Map<String, String> hours, int stay) {
        return late(order, coords, home, depart, hours, stay) * 1_000_000.0 + length(order, coords, home);
    }

    private static double length(List<Slot> order, Map<String, double[]> coords, double[] home) {
        double sum = 0;
        double[] prev = home;
        for (Slot s : order) {
            double[] here = coords.get(s.id());
            if (prev != null) sum += ScheduleService.meters(prev[0], prev[1], here[0], here[1]);
            prev = here;
        }
        return home == null ? sum : sum + ScheduleService.meters(prev[0], prev[1], home[0], home[1]);
    }

    /** 영업시간 안에 머물 수 없는 장소 수. 문 열기 전에 도착하면 열 때까지 기다린다. */
    private static int late(List<Slot> order, Map<String, double[]> coords, double[] home, LocalTime depart, Map<String, String> hours, int stay) {
        int now = depart.toSecondOfDay() / 60, bad = 0;
        double[] prev = home;
        for (Slot s : order) {
            double[] here = coords.get(s.id());
            now += prev == null ? 0 : minutes(prev, here);
            int start = start(hours.get(s.id()), now, stay);
            if (start < 0) bad++;
            else now = start;
            now += stay;
            prev = here;
        }
        return bad;
    }

    /**
     * "10:00-18:00, 19:00-22:00"에서 arrive 이후 stay분 머물 수 있는 가장 이른 시작 시각(분). 열 때까지 기다리는 것 포함.
     * 그런 구간이 없으면 -1. 정보 없음·24시간·휴무 문자열은 도착 시각 그대로(휴무는 앞 단계에서 이미 걸렀다).
     */
    static int start(String hours, int arrive, int stay) {
        if (hours == null || !hours.contains(":")) return arrive;
        for (String range : hours.split(", ")) {
            String[] t = range.split("-");
            int o = toMinutes(t[0]), c = toMinutes(t[1]);
            if (c <= o) c += 1440; // 자정 넘어 닫는 곳
            int begin = Math.max(arrive, o);
            if (begin + stay <= c) return begin;
        }
        return -1;
    }

    private static int toMinutes(String hhmm) {
        return LocalTime.parse(hhmm).toSecondOfDay() / 60;
    }

    // shortcut: 직선거리 추정이라 실제와 다를 수 있음, 정확한 값은 구간을 누르면 NAVITIME으로 확인
    static int minutes(double[] a, double[] b) {
        double m = ScheduleService.meters(a[0], a[1], b[0], b[1]) * 1.3; // 직선 → 실제 길
        return (int) Math.round(m <= 1200 ? m / 80 : m / 400 + 10); // 도보 분속 80m, 전철 평균 24km/h + 대기·환승 10분
    }
}
