package org.example.user.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import jakarta.mail.internet.InternetAddress;
import org.example.support.FakeRedis;
import org.example.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.util.ReflectionTestUtils;

class EmailVerificationServiceTest {

    private JavaMailSender mailSender;
    private EmailVerificationService service;

    @BeforeEach
    void setUp() {
        mailSender = mock(JavaMailSender.class);
        service = new EmailVerificationService(mailSender, mock(UserRepository.class), new FakeRedis().template);
    }

    private String sendAndCaptureCode(String email) {
        service.sendCode(email, "ko");
        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(captor.capture());
        return captor.getValue().getText().replaceAll("(?s).*인증코드: (\\d{6}).*", "$1");
    }

    @Test
    void 올바른_코드로_인증하면_회원가입_가능() {
        String code = sendAndCaptureCode("a@test.com");

        assertThatThrownBy(() -> service.requireVerified("a@test.com")).hasMessageContaining("인증이 필요");
        service.verifyCode("A@test.com ", code);
        assertThatCode(() -> service.requireVerified("a@test.com")).doesNotThrowAnyException();

        service.clear("a@test.com");
        assertThatThrownBy(() -> service.requireVerified("a@test.com")).hasMessageContaining("인증이 필요");
    }

    @Test
    void 틀린_코드를_5번_넘게_입력하면_코드_폐기() {
        String code = sendAndCaptureCode("b@test.com");
        String wrong = code.equals("000000") ? "111111" : "000000";

        for (int i = 0; i < 5; i++) {
            assertThatThrownBy(() -> service.verifyCode("b@test.com", wrong)).hasMessageContaining("올바르지 않");
        }
        assertThatThrownBy(() -> service.verifyCode("b@test.com", code)).hasMessageContaining("초과");
        assertThatThrownBy(() -> service.verifyCode("b@test.com", code)).hasMessageContaining("만료");
    }

    @Test
    void 보내는_사람_이름은_Cheezemap_life() throws Exception {
        ReflectionTestUtils.setField(service, "from", "noreply@test.com");
        service.sendCode("from@test.com", "ko");
        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(captor.capture());

        InternetAddress from = new InternetAddress(captor.getValue().getFrom(), true);
        assertThat(from.getPersonal()).isEqualTo("Cheezemap.life");
        assertThat(from.getAddress()).isEqualTo("noreply@test.com");
    }

    @Test
    void 일분_안에_재발송_불가() {
        service.sendCode("c@test.com", null);
        assertThatThrownBy(() -> service.sendCode("c@test.com", null)).hasMessageContaining("1분");
        verify(mailSender).send(any(SimpleMailMessage.class));
    }

    @Test
    void 요청한_언어로_메일_발송_모르는_언어는_한국어() {
        service.sendCode("ja@test.com", "ja");
        service.sendCode("xx@test.com", "xx");
        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender, times(2)).send(captor.capture());

        assertThat(captor.getAllValues().get(0).getSubject()).contains("メール認証コード");
        assertThat(captor.getAllValues().get(1).getSubject()).contains("이메일 인증코드");
    }
}
