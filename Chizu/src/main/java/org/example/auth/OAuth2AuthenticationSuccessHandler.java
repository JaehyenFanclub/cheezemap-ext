package org.example.auth;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;

import org.example.auth.service.SocialLoginService;
import org.example.user.dto.LoginResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.authentication.SimpleUrlAuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

@Component
public class OAuth2AuthenticationSuccessHandler extends SimpleUrlAuthenticationSuccessHandler {

    private final String successRedirectUri;
    private final String failureRedirectUri;
    private final SocialLoginService socialLoginService;

    public OAuth2AuthenticationSuccessHandler(
            @Value("${app.oauth2.success-redirect-uri:/}") String successRedirectUri,
            @Value("${app.oauth2.failure-redirect-uri:/}") String failureRedirectUri,
            SocialLoginService socialLoginService
    ) {
        this.successRedirectUri = successRedirectUri;
        this.failureRedirectUri = failureRedirectUri;
        this.socialLoginService = socialLoginService;
    }

    @Override
    public void onAuthenticationSuccess(
            HttpServletRequest request,
            HttpServletResponse response,
            Authentication authentication
    ) throws IOException {
        // 로그인 상태는 JWT로만 유지하므로 OAuth2 진행용 세션은 끊는다
        if (request.getSession(false) != null) {
            request.getSession(false).invalidate();
        }

        try {
            String registrationId = OAuth2RedirectSupport.extractRegistrationId(request);
            LoginResponse loginResponse = socialLoginService.loginFromOAuth(authentication, registrationId);

            // URL에 넣으면 접속 로그와 방문 기록에 남는다. 프론트가 읽고 바로 지우는 쿠키로 준다
            response.addHeader(HttpHeaders.SET_COOKIE, ResponseCookie.from("oauth_token", loginResponse.token())
                    .path("/").maxAge(60).sameSite("Lax").secure(request.isSecure()).build().toString());
            getRedirectStrategy().sendRedirect(request, response,
                    OAuth2RedirectSupport.resolveRedirectUri(request, successRedirectUri));
        } catch (RuntimeException ex) {
            getRedirectStrategy().sendRedirect(
                    request,
                    response,
                    OAuth2RedirectSupport.buildRedirectUri(
                            request,
                            failureRedirectUri,
                            "oauth_error",
                            OAuth2RedirectSupport.encodeOAuthError(ex.getMessage())
                    )
            );
        }
    }
}
