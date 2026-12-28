package org.example.config;

import jakarta.servlet.http.HttpServletResponse;
import java.nio.charset.StandardCharsets;
import lombok.RequiredArgsConstructor;
import org.example.auth.OAuth2AuthenticationFailureHandler;
import org.example.auth.OAuth2AuthenticationSuccessHandler;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
@EnableWebSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final OAuth2AuthenticationSuccessHandler oauth2SuccessHandler;
    private final OAuth2AuthenticationFailureHandler oauth2FailureHandler;

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            JwtAuthenticationFilter jwtAuthenticationFilter
    ) {
        try {
            http
                .csrf(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)

                // 프론트는 같은 출처(nginx/Vite 프록시)로만 호출하므로 CORS를 열지 않는다
                .cors(AbstractHttpConfigurer::disable)

                .sessionManagement(session ->
                        session.sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED)
                )

                .oauth2Login(oauth2 -> oauth2
                        .successHandler(oauth2SuccessHandler)
                        .failureHandler(oauth2FailureHandler)
                )

                .authorizeHttpRequests(auth -> auth

                        // API 문서 / 업로드 이미지 / 에러
                        .requestMatchers(
                                "/swagger-ui/**",
                                "/swagger-ui.html",
                                "/v3/api-docs/**",
                                "/userImg/**",
                                "/reviewImg/**",
                                "/placeImg/**",
                                "/menuImg/**",
                                "/error"
                        ).permitAll()

                        // OAuth2
                        .requestMatchers(
                                "/oauth2/**",
                                "/login/oauth2/**"
                        ).permitAll()

                        // 회원가입 / 로그인
                        .requestMatchers(
                                HttpMethod.POST,
                                "/user/signup",
                                "/user/email/send",
                                "/user/email/verify",
                                "/user/auth/login"
                        ).permitAll()

                        .requestMatchers(
                                HttpMethod.GET,
                                "/user/auth/oauth2/providers"
                        ).permitAll()

                        // 장소·메뉴: 조회는 공개, 등록·수정·삭제는 관리자만 (리뷰·선호도 쓰기는 로그인)
                        .requestMatchers(
                                HttpMethod.GET,
                                "/place/**"
                        ).permitAll()
                        .requestMatchers(
                                "/place",
                                "/place/{placeId}",
                                "/place/{placeId}/photo/**",
                                "/place/{placeId}/menu/**"
                        ).hasRole("ADMIN")

                        // AutoPlace 조회
                        .requestMatchers(
                                HttpMethod.GET,
                                "/api/places/**"
                        ).permitAll()

                        // 리뷰 번역 (공개)
                        .requestMatchers(
                                HttpMethod.POST,
                                "/api/translate"
                        ).permitAll()

                        // NAVITIME 대중교통 경로 (공개)
                        .requestMatchers(
                                HttpMethod.GET,
                                "/api/route/transit"
                        ).permitAll()

                        .requestMatchers(
                                HttpMethod.GET,
                                "/api/public/**"
                        ).permitAll()

                        // 나머지는 로그인 필요
                        .anyRequest().authenticated()
                )

                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint((request, response, authException) -> {
                            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            response.getWriter().write(
                                    "{\"msg\":\"로그인이 필요합니다.\",\"stat\":\"401\"}"
                            );
                        })
                        .accessDeniedHandler((request, response, accessDeniedException) -> {
                            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                            response.setCharacterEncoding(StandardCharsets.UTF_8.name());
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            response.getWriter().write(
                                    "{\"msg\":\"접근 권한이 없습니다.\",\"stat\":\"403\"}"
                            );
                        })
                )

                .addFilterBefore(
                        jwtAuthenticationFilter,
                        UsernamePasswordAuthenticationFilter.class
                );

            return http.build();
        } catch (Exception e) {
            throw new IllegalStateException("SecurityFilterChain 구성에 실패했습니다.", e);
        }
    }

}
