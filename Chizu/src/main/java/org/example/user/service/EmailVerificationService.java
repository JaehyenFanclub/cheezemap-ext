package org.example.user.service;

import java.security.SecureRandom;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.example.user.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

// 인증 상태는 Redis에 TTL로 보관해 서버 재시작·다중 인스턴스에서도 유지된다.
@Slf4j
@Service
@RequiredArgsConstructor
public class EmailVerificationService {

    private static final Duration CODE_TTL = Duration.ofMinutes(5);
    private static final Duration VERIFIED_TTL = Duration.ofMinutes(30);
    private static final Duration RESEND_COOLDOWN = Duration.ofSeconds(60);
    private static final int MAX_ATTEMPTS = 5;
    private static final String SENDER_NAME = "Cheezemap.life";

    private static final String CODE = "email:code:";
    private static final String ATTEMPTS = "email:attempts:";
    private static final String COOLDOWN = "email:cooldown:";
    private static final String VERIFIED = "email:verified:";

    private final JavaMailSender mailSender;
    private final UserRepository userRepository;
    private final StringRedisTemplate redis;
    private final SecureRandom random = new SecureRandom();

    @Value("${MAIL_FROM:${spring.mail.username:}}")
    private String from;

    // 언어 코드 → {제목, 본문}. 프론트 i18n의 ko/ja/en과 맞춘다.
    private static final Map<String, String[]> MAIL_TEXTS = Map.of(
            "ko", new String[]{"[CHEESE MAP] 이메일 인증코드",
                    "인증코드: %s\n\n5분 안에 회원가입 화면에 입력해주세요."},
            "ja", new String[]{"[CHEESE MAP] メール認証コード",
                    "認証コード: %s\n\n5分以内に会員登録画面で入力してください。"},
            "en", new String[]{"[CHEESE MAP] Email verification code",
                    "Verification code: %s\n\nPlease enter it on the sign-up screen within 5 minutes."}
    );

    public void sendCode(String rawEmail, String language) {
        String email = normalize(rawEmail);
        if (userRepository.existsByEmailIgnoreCaseAndDeletedFalse(email)) {
            throw new IllegalArgumentException("이미 사용 중인 이메일입니다.");
        }

        ValueOperations<String, String> ops = redis.opsForValue();
        // SET NX: 재발송 대기와 동시 요청을 한 번에 막는다
        if (!Boolean.TRUE.equals(ops.setIfAbsent(COOLDOWN + email, "1", RESEND_COOLDOWN))) {
            throw new IllegalArgumentException("인증코드는 1분 후에 다시 요청할 수 있습니다.");
        }

        String code = String.format("%06d", random.nextInt(1_000_000));
        redis.delete(List.of(ATTEMPTS + email, VERIFIED + email));
        ops.set(CODE + email, code, CODE_TTL);

        SimpleMailMessage message = new SimpleMailMessage();
        // 이름에 '.'이 있어 따옴표로 감싼다(RFC 5322)
        message.setFrom("\"" + SENDER_NAME + "\" <" + from + ">");
        message.setTo(email);
        String[] text = MAIL_TEXTS.getOrDefault(language == null ? "ko" : language, MAIL_TEXTS.get("ko"));
        message.setSubject(text[0]);
        message.setText(text[1].formatted(code));
        try {
            mailSender.send(message);
        } catch (MailException e) {
            log.warn("인증 메일 발송 실패: {}", e.getMessage(), e);
            redis.delete(List.of(CODE + email, COOLDOWN + email));
            throw new IllegalArgumentException("인증 메일 발송에 실패했습니다. 잠시 후 다시 시도해주세요.");
        }
    }

    public void verifyCode(String rawEmail, String code) {
        String email = normalize(rawEmail);
        ValueOperations<String, String> ops = redis.opsForValue();
        String stored = ops.get(CODE + email);
        if (stored == null) {
            throw new IllegalArgumentException("인증코드가 만료되었습니다. 다시 요청해주세요.");
        }
        // 무차별 대입 방지: INCR은 원자적이라 동시 요청도 정확히 센다
        Long attempts = ops.increment(ATTEMPTS + email);
        if (attempts != null && attempts == 1) {
            redis.expire(ATTEMPTS + email, CODE_TTL);
        }
        if (attempts == null || attempts > MAX_ATTEMPTS) {
            redis.delete(List.of(CODE + email, ATTEMPTS + email));
            throw new IllegalArgumentException("인증 시도 횟수를 초과했습니다. 다시 요청해주세요.");
        }
        if (!stored.equals(code == null ? "" : code.trim())) {
            throw new IllegalArgumentException("인증코드가 올바르지 않습니다.");
        }
        redis.delete(List.of(CODE + email, ATTEMPTS + email));
        ops.set(VERIFIED + email, "1", VERIFIED_TTL);
    }

    public void requireVerified(String rawEmail) {
        if (!Boolean.TRUE.equals(redis.hasKey(VERIFIED + normalize(rawEmail)))) {
            throw new IllegalArgumentException("이메일 인증이 필요합니다.");
        }
    }

    public void clear(String rawEmail) {
        String email = normalize(rawEmail);
        redis.delete(List.of(CODE + email, ATTEMPTS + email, COOLDOWN + email, VERIFIED + email));
    }

    private static String normalize(String email) {
        return email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
    }
}
