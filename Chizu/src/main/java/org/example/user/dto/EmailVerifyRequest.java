package org.example.user.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

@Schema(description = "이메일 인증코드 확인 요청")
public record EmailVerifyRequest(
        @Schema(description = "이메일", example = "hong@example.com")
        @NotBlank(message = "이메일은 필수입니다.")
        @Email(message = "이메일 형식이 올바르지 않습니다.")
        String email,

        @Schema(description = "인증코드 6자리", example = "123456")
        @NotBlank(message = "인증코드는 필수입니다.")
        String code
) {
}
