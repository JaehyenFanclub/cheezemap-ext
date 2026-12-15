package org.example.schedule.entity;

import jakarta.persistence.*;
import lombok.*;
import org.example.user.entity.User;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;

@Getter
@Entity
@Builder
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@AllArgsConstructor
public class Schedule {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long scheduleId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    private Long groupId;
    private String title;
    private LocalDate startDate;
    private int days;
    private LocalTime departTime;

    // 숙소: 매일 여기서 출발하고 돌아온다 (없으면 null)
    private String lodgingName;
    private Double lodgingLat;
    private Double lodgingLng;
    private String returnMinutes; // 날마다 숙소 복귀 이동 분, "20,35" 형식

    @Enumerated(EnumType.STRING)
    private org.example.schedule.dto.TripTheme theme; // 없으면 테마 없이 만든 일정

    @Column(columnDefinition = "TEXT")
    private String excludedNote;

    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();

    @Builder.Default
    @OneToMany(mappedBy = "schedule", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("dayIndex, orderIndex")
    private List<ScheduleItem> items = new ArrayList<>();
}
