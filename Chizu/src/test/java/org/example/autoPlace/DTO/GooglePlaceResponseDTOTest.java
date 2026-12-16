package org.example.autoPlace.DTO;

import static org.junit.jupiter.api.Assertions.*;

import java.time.DayOfWeek;
import org.example.schedule.service.PlaceHoursClient;
import org.junit.jupiter.api.Test;

class GooglePlaceResponseDTOTest {

    @Test
    void RestTemplate과_같은_Jackson3로_영업시간을_읽는다() {
        String json = "{\"id\":\"x\",\"regularOpeningHours\":{\"openNow\":true,\"periods\":["
                + "{\"open\":{\"day\":1,\"hour\":11,\"minute\":0},\"close\":{\"day\":1,\"hour\":21,\"minute\":30}}]}}";
        var dto = tools.jackson.databind.json.JsonMapper.builder().build().readValue(json, GooglePlaceResponseDTO.class);
        var hours = PlaceHoursClient.hoursOf(new com.fasterxml.jackson.databind.ObjectMapper().valueToTree(dto.getRegularOpeningHours()));
        assertEquals("11:00-21:30", hours.get(DayOfWeek.MONDAY));
    }
}
