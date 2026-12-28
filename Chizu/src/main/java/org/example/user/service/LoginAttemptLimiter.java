package org.example.user.service;

import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.TimeUnit;
import lombok.RequiredArgsConstructor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

// 무차별 대입 방지: 이메일별 실패 횟수와 IP별 시도 횟수를 Redis 카운터(INCR + TTL)로 센다.
@Component
@RequiredArgsConstructor
public class LoginAttemptLimiter {

    static final String TOO_MANY = "로그인 시도가 너무 많습니다. %d분 후 다시 시도해주세요.";
    private static final int MAX_FAILS = 5;
    // 5번 틀릴 때마다 잠금이 길어진다: 5분 → 15분 → 30분(이후 계속 30분)
    static final Duration[] LOCKS = {Duration.ofMinutes(5), Duration.ofMinutes(15), Duration.ofMinutes(30)};
    // 마지막 실패 후 하루가 지나면 단계가 처음으로 돌아간다.
    private static final Duration FAIL_MEMORY = Duration.ofDays(1);
    private static final int MAX_PER_IP = 20;
    private static final Duration IP_WINDOW = Duration.ofMinutes(1);

    private final StringRedisTemplate redis;

    public void check(String email, String ip) {
        Long ipCount = redis.opsForValue().increment("login:ip:" + ip);
        if (ipCount != null && ipCount == 1) {
            redis.expire("login:ip:" + ip, IP_WINDOW);
        }
        if (Boolean.TRUE.equals(redis.hasKey(key("lock", email)))) {
            throw tooMany(key("lock", email));
        }
        if (ipCount != null && ipCount > MAX_PER_IP) {
            throw tooMany("login:ip:" + ip);
        }
    }

    // 잠금 키의 남은 TTL을 분 단위(올림, 최소 1분)로 안내한다.
    private ResponseStatusException tooMany(String key) {
        Long seconds = redis.getExpire(key, TimeUnit.SECONDS);
        long minutes = Math.max(1, ((seconds == null ? 0 : seconds) + 59) / 60);
        return new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS, TOO_MANY.formatted(minutes));
    }

    public void fail(String email) {
        Long fails = redis.opsForValue().increment(key("fail", email));
        redis.expire(key("fail", email), FAIL_MEMORY);
        if (fails != null && fails % MAX_FAILS == 0) {
            int step = (int) Math.min(fails / MAX_FAILS, LOCKS.length) - 1;
            redis.opsForValue().set(key("lock", email), "1", LOCKS[step]);
        }
    }

    public void reset(String email) {
        redis.delete(List.of(key("fail", email), key("lock", email)));
    }

    private static String key(String type, String email) {
        return "login:" + type + ":" + (email == null ? "" : email.trim().toLowerCase(Locale.ROOT));
    }
}
