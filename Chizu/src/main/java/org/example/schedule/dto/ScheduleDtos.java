package org.example.schedule.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

public class ScheduleDtos {
    public record SuggestRequest(@NotNull Long groupId, @NotNull LocalDate startDate, @Min(1) @Max(7) int days,
                                 LocalTime departTime, boolean includeExtra, String language,
                                 @Size(max = 200) String lodgingName, Double lodgingLat, Double lodgingLng, @Size(max = 100) String title, TripTheme theme) {}

    public record ScheduleSummary(Long scheduleId, String title, LocalDate startDate, int days, LocalDateTime createdAt) {}

    public record ItemDto(Long placeId, String name, Double lat, Double lng, int orderIndex, Integer travelMinutes, String travelNote, String openingHours) {}

    public record ExcludedDto(Long placeId, String name, String reason) {}

    public record ScheduleDetail(Long scheduleId, String title, LocalDate startDate, int days, LocalTime departTime,
                                 List<List<ItemDto>> plan, List<ExcludedDto> excluded,
                                 String lodgingName, Double lodgingLat, Double lodgingLng, List<Integer> returnMinutes, TripTheme theme) {}
}
