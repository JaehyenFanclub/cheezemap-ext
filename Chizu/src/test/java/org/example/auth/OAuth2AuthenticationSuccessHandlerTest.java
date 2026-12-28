package org.example.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import org.example.auth.service.SocialLoginService;
import org.example.user.dto.LoginResponse;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;

class OAuth2AuthenticationSuccessHandlerTest {

    @Test
    void 토큰은_URL이_아니라_짧은_쿠키로_주고_세션은_끊는다() throws Exception {
        SocialLoginService service = mock(SocialLoginService.class);
        when(service.loginFromOAuth(any(), eq("google"))).thenReturn(new LoginResponse("ok", "200", "a.b.c"));
        var request = new MockHttpServletRequest("GET", "/login/oauth2/code/google");
        var session = new MockHttpSession();
        request.setSession(session);
        var response = new MockHttpServletResponse();

        new OAuth2AuthenticationSuccessHandler("/", "/", service).onAuthenticationSuccess(request, response, null);

        assertThat(response.getRedirectedUrl()).isEqualTo("/");
        assertThat(response.getHeader("Set-Cookie")).contains("oauth_token=a.b.c", "Path=/", "Max-Age=60", "SameSite=Lax");
        assertThat(session.isInvalid()).isTrue();
    }
}
