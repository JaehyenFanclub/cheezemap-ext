package org.example.user.service;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;

import org.example.support.FakeRedis;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

class LoginAttemptLimiterTest {

    private final FakeRedis redis = new FakeRedis();
    private final LoginAttemptLimiter limiter = new LoginAttemptLimiter(redis.template);

    private void failFiveTimes() {
        for (int i = 0; i < 5; i++) {
            limiter.check("a@test.com", "1.1.1." + i);
            limiter.fail("a@test.com");
        }
    }

    @Test
    void 다섯번_실패할때마다_잠금이_5분_15분_30분으로_늘어난다() {
        for (int step = 0; step < 3; step++) {
            failFiveTimes();
            assertThatThrownBy(() -> limiter.check("A@test.com ", "2.2.2.2"))
                    .isInstanceOf(ResponseStatusException.class)
                    .hasMessageContaining("429")
                    .hasMessageContaining("1분 후"); // FakeRedis는 TTL이 없어 최소값 1분
            verify(redis.template.opsForValue()).set("login:lock:a@test.com", "1", LoginAttemptLimiter.LOCKS[step]);
            redis.store.remove("login:lock:a@test.com"); // 잠금 만료 흉내
        }
    }

    @Test
    void 성공하면_실패횟수와_잠금이_풀린다() {
        failFiveTimes();
        limiter.reset("a@test.com");
        assertThatCode(() -> limiter.check("a@test.com", "3.3.3.3")).doesNotThrowAnyException();
        assertThatCode(() -> limiter.fail("a@test.com")).doesNotThrowAnyException();
        assertThatCode(() -> limiter.check("a@test.com", "3.3.3.3")).doesNotThrowAnyException(); // 1회째라 잠금 없음
    }

    @Test
    void 같은_IP는_분당_20회까지() {
        for (int i = 0; i < 20; i++) {
            String email = "user" + i + "@test.com";
            assertThatCode(() -> limiter.check(email, "9.9.9.9")).doesNotThrowAnyException();
        }
        assertThatThrownBy(() -> limiter.check("other@test.com", "9.9.9.9"))
                .isInstanceOf(ResponseStatusException.class);
    }
}
