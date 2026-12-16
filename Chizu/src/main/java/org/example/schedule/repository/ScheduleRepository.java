package org.example.schedule.repository;

import org.example.schedule.entity.Schedule;
import org.example.user.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ScheduleRepository extends JpaRepository<Schedule, Long> {
    List<Schedule> findByUserOrderByCreatedAtDesc(User user);
}
