package org.example.schedule.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.*;

import java.time.DayOfWeek;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;

class PlaceHoursClientTest {

    private MockRestServiceServer server;
    private PlaceHoursClient client;

    @BeforeEach
    void setUp() {
        RestTemplate rt = new RestTemplate();
        server = MockRestServiceServer.bindTo(rt).build();
        client = new PlaceHoursClient(rt);
        ReflectionTestUtils.setField(client, "apiKey", "k");
    }

    private void respond(String json) {
        server.expect(r -> {}).andRespond(withSuccess(json, MediaType.APPLICATION_JSON));
    }

    @Test
    void 월금_영업이면_토일_휴무() {
        respond("{\"regularOpeningHours\":{\"periods\":[{\"open\":{\"day\":1},\"close\":{}},{\"open\":{\"day\":2},\"close\":{}},{\"open\":{\"day\":3},\"close\":{}},{\"open\":{\"day\":4},\"close\":{}},{\"open\":{\"day\":5},\"close\":{}}]}}");
        assertEquals(Set.of(DayOfWeek.SATURDAY, DayOfWeek.SUNDAY), client.closedDays("x"));
    }

    @Test
    void 요일별_영업시간을_구간까지_읽는다() {
        respond("{\"regularOpeningHours\":{\"periods\":[{\"open\":{\"day\":1,\"hour\":11,\"minute\":0},\"close\":{\"day\":1,\"hour\":14,\"minute\":30}},"
                + "{\"open\":{\"day\":1,\"hour\":17,\"minute\":0},\"close\":{\"day\":1,\"hour\":22,\"minute\":0}}]}}");
        var hours = client.weeklyHours("x");
        assertEquals("11:00-14:30, 17:00-22:00", hours.get(DayOfWeek.MONDAY));
        assertFalse(hours.containsKey(DayOfWeek.TUESDAY));
    }

    @Test
    void 같은_장소는_한번만_조회한다() {
        respond("{\"regularOpeningHours\":{\"periods\":[{\"open\":{\"day\":0}}]}}"); // 응답은 한 번만 준비
        client.closedDays("x");
        assertEquals(Set.of(), client.closedDays("x"));
        server.verify();
    }

    @Test
    void 연중무휴_24시간이면_빈_Set() {
        respond("{\"regularOpeningHours\":{\"periods\":[{\"open\":{\"day\":0}}]}}");
        assertEquals(Set.of(), client.closedDays("x"));
    }

    @Test
    void 영업시간_없으면_null() {
        respond("{}");
        assertNull(client.closedDays("x"));
    }

    @Test
    void HTTP_500이면_null() {
        server.expect(r -> {}).andRespond(withServerError());
        assertNull(client.closedDays("x"));
    }
}
