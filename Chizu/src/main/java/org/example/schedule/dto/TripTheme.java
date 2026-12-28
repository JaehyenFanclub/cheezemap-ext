package org.example.schedule.dto;

import java.time.LocalTime;
import java.util.List;

/** 여행 테마. 추천 후보 종류(Google Places 타입), 일정 속도, AI 규칙을 서버가 정한다. 자유 입력을 받지 않아 프롬프트가 흔들리지 않는다. */
public enum TripTheme {
    FAMILY("가족여행(아이 동반)", 5, LocalTime.of(19, 0), 90, List.of("zoo", "aquarium", "amusement_park", "park", "museum"),
            "추가 후보 중 동물원·수족관·공원·체험형 장소를 우선 넣고, 술집·야간 장소는 넣지 마라. 오후에 쉬어 갈 카페나 공원 1곳."),
    COUPLE("커플여행", 6, LocalTime.of(22, 0), 60, List.of("observation_deck", "art_gallery", "cafe", "restaurant", "park"),
            "분위기 좋은 카페·전망대·미술관을 우선 넣고, 하루 마지막은 야경 명소나 저녁 식사로."),
    FRIENDS("친구여행", 7, LocalTime.of(23, 0), 60, List.of("tourist_attraction", "shopping_mall", "restaurant", "bar", "amusement_park"),
            "활동적인 명소·쇼핑·맛집을 우선 넣고, 저녁엔 번화가나 술집도 좋다."),
    SOLO("혼자여행", 7, LocalTime.of(21, 0), 60, List.of("museum", "art_gallery", "cafe", "tourist_attraction", "book_store"),
            "혼자 둘러보기 좋은 박물관·미술관·카페를 우선 넣고, 이동 효율을 가장 중시하라.");

    /** 테마를 고르지 않았을 때의 후보 종류 */
    public static final List<String> DEFAULT_TYPES = List.of("tourist_attraction", "museum", "park", "restaurant", "cafe");

    public final String label;
    public final int maxPerDay;
    public final LocalTime backBy;
    public final int stayMinutes;
    public final List<String> placeTypes;
    public final String rule;

    TripTheme(String label, int maxPerDay, LocalTime backBy, int stayMinutes, List<String> placeTypes, String rule) {
        this.label = label;
        this.maxPerDay = maxPerDay;
        this.backBy = backBy;
        this.stayMinutes = stayMinutes;
        this.placeTypes = placeTypes;
        this.rule = rule;
    }

    /** 프롬프트에 넣을 테마 규칙. 그룹 장소는 사용자가 고른 곳이라 빼지 않게 한다. */
    public String prompt() {
        return "여행 테마: %s\n- 하루 최대 %d곳, %s 전에 일정을 마친다\n- %s\n- 그룹 장소(g:)는 테마와 안 맞아도 빼지 말고, 테마에 맞는 시간대에 배치하라. 하루 최대를 넘으면 추가 후보(c:)를 먼저 빼고 그룹 장소를 채워라\n"
                .formatted(label, maxPerDay, backBy, rule);
    }
}
