package org.example.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Date;
import org.example.support.FakeRedis;
import org.junit.jupiter.api.Test;

class TokenBlacklistTest {

    private final FakeRedis redis = new FakeRedis();
    private final TokenBlacklist blacklist = new TokenBlacklist(redis.template);

    @Test
    void 로그아웃한_토큰은_해시로_저장되고_차단된다() {
        blacklist.add("my.jwt.token", new Date(System.currentTimeMillis() + 60_000));

        assertThat(blacklist.contains("my.jwt.token")).isTrue();
        assertThat(blacklist.contains("other.jwt.token")).isFalse();
        assertThat(redis.store.keySet()).noneMatch(k -> k.contains("my.jwt.token"));
    }

    @Test
    void 이미_만료된_토큰은_저장하지_않는다() {
        blacklist.add("expired.token", new Date(System.currentTimeMillis() - 1_000));

        assertThat(redis.store).isEmpty();
    }
}
