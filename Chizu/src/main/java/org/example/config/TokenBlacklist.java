package org.example.config;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.Date;
import java.util.HexFormat;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Component;

// 로그아웃한 토큰을 만료 시각까지 Redis에 보관한다. 키는 토큰 원문이 아닌 해시라 Redis가 노출돼도 토큰을 재사용할 수 없다.
@Component
public class TokenBlacklist {

    private static final String PREFIX = "blacklist:";

    private final StringRedisTemplate redis;

    public TokenBlacklist(StringRedisTemplate redis) {
        this.redis = redis;
    }

    public void add(String token, Date expiration) {
        long ttlMs = expiration.getTime() - System.currentTimeMillis();
        if (ttlMs > 0) {
            redis.opsForValue().set(key(token), "1", Duration.ofMillis(ttlMs));
        }
    }

    public boolean contains(String token) {
        return Boolean.TRUE.equals(redis.hasKey(key(token)));
    }

    private static String key(String token) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8));
            return PREFIX + HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
