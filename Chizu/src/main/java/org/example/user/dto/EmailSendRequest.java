package org.example.user.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

@Schema(description = "이메일 인증코드 발송 요청")
public record EmailSendRequest(
        @Schema(description = "이메일", example = "hong@example.com")
        @NotBlank(message = "이메일은 필수입니다.")
        @Email(message = "이메일 형식이 올바르지 않습니다.")
        String email,

        @Schema(description = "메일 언어 (ko, ja, en). 없거나 모르는 값이면 ko", example = "ko")
        String language
) {
}
