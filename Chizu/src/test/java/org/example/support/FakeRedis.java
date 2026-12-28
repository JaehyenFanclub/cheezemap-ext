package org.example.support;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Duration;
import java.util.Collection;
import java.util.HashMap;
import java.util.Map;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;

// shortcut: TTL은 흉내 내지 않는 메모리 Redis 대역, 만료 동작을 테스트해야 하면 Testcontainers로 교체
public final class FakeRedis {

    public final Map<String, String> store = new HashMap<>();
    public final StringRedisTemplate template = mock(StringRedisTemplate.class);

    @SuppressWarnings("unchecked")
    public FakeRedis() {
        ValueOperations<String, String> ops = mock(ValueOperations.class);
        when(template.opsForValue()).thenReturn(ops);

        doAnswer(i -> store.put(i.getArgument(0), i.getArgument(1)))
                .when(ops).set(anyString(), anyString(), any(Duration.class));
        when(ops.setIfAbsent(anyString(), anyString(), any(Duration.class)))
                .thenAnswer(i -> store.putIfAbsent(i.getArgument(0), i.getArgument(1)) == null);
        when(ops.get(any())).thenAnswer(i -> store.get((String) i.getArgument(0)));
        when(ops.increment(anyString())).thenAnswer(i -> Long.parseLong(
                store.merge(i.getArgument(0), "1", (a, b) -> String.valueOf(Long.parseLong(a) + 1))));
        when(template.hasKey(anyString())).thenAnswer(i -> store.containsKey((String) i.getArgument(0)));
        when(template.delete(anyString())).thenAnswer(i -> store.remove((String) i.getArgument(0)) != null);
        when(template.delete(anyCollection())).thenAnswer(i -> {
            Collection<String> keys = i.getArgument(0);
            return keys.stream().filter(k -> store.remove(k) != null).count();
        });
    }
}
