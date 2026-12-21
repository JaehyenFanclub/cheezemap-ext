package org.example.autoPlace.Controller;


import lombok.RequiredArgsConstructor;
import org.example.autoPlace.DTO.AutoPlaceResponseDto;
import org.example.autoPlace.Service.AutoPlaceService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/places")
@RequiredArgsConstructor
public class AutoPlaceController {

    private final AutoPlaceService autoPlaceService;

    /**
     * Google Place ID 기반 장소 상세 정보 조회 및 저장
     */
    @GetMapping("/{placeId}")
    public ResponseEntity<AutoPlaceResponseDto> getPlace(@PathVariable("placeId") String placeId) {
        AutoPlaceResponseDto place = autoPlaceService.getOrFetchPlace(placeId);
        return ResponseEntity.ok(place);
    }
}
