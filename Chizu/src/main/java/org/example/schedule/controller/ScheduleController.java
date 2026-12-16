package org.example.schedule.controller;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.example.config.JwtAuthenticationFilter;
import org.example.schedule.dto.ScheduleDtos.*;
import org.example.schedule.service.ScheduleService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/schedules")
@Tag(name = "Schedule", description = "AI 여행 일정 API")
public class ScheduleController {
    private final ScheduleService service;

    @Operation(summary = "AI 일정 제안", description = "그룹의 장소로 날짜별 일정을 만들어 저장합니다.")
    @PostMapping("/suggest")
    public ScheduleDetail suggest(@RequestHeader(JwtAuthenticationFilter.TOKEN_HEADER) String token,
                                  @Valid @RequestBody SuggestRequest req) {
        return service.suggest(token, req);
    }

    @Operation(summary = "내 일정 목록")
    @GetMapping
    public List<ScheduleSummary> list(@RequestHeader(JwtAuthenticationFilter.TOKEN_HEADER) String token) {
        return service.list(token);
    }

    @Operation(summary = "일정 상세")
    @GetMapping("/{id}")
    public ScheduleDetail detail(@RequestHeader(JwtAuthenticationFilter.TOKEN_HEADER) String token, @PathVariable Long id) {
        return service.detail(token, id);
    }

    @Operation(summary = "일정 삭제")
    @DeleteMapping("/{id}")
    public void delete(@RequestHeader(JwtAuthenticationFilter.TOKEN_HEADER) String token, @PathVariable Long id) {
        service.delete(token, id);
    }
}
