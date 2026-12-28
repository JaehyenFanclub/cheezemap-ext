package org.example.placeGroup.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

@Schema(description = "그룹에 장소 추가 dto")
public record AddPlaceDto(
        @Schema(description = "장소ID", example = "11")
        @NotNull(message = "추가하려는 장소의 ID는 필수입니다.")
        Long placeId,

        @Schema(description = "그룹ID", example = "111")
        @NotNull(message = "추가하려는 대상의 그룹ID는 필수입니다.")
        Long groupId,

        @Schema(description = "장소 메모", example = "창가 자리")
        @Size(max = 200, message = "장소 메모는 200자 이하여야 합니다.")
        String memo
) {
}
