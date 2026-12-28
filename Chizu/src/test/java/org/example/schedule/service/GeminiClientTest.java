package org.example.schedule.service;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.*;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;

class GeminiClientTest {

    private MockRestServiceServer server;
    private GeminiClient client;

    @BeforeEach
    void setUp() {
        RestTemplate rt = new RestTemplate();
        server = MockRestServiceServer.bindTo(rt).build();
        client = new GeminiClient(rt);
        ReflectionTestUtils.setField(client, "configuredApiKey", "k");
        ReflectionTestUtils.setField(client, "model", "gemini-2.5-flash");
    }

    private void respondText(String text) {
        String body = "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":" + quote(text) + "}]}}]}";
        server.expect(requestTo("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));
    }

    private static String quote(String s) {
        return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
    }

    @Test
    void 정상응답을_Plan으로_파싱한다() {
        respondText("{\"days\":[[{\"id\":\"g:1\"}]],\"excluded\":[]}");
        assertEquals("g:1", client.generate("p").days().get(0).get(0).id());
    }

    @Test
    void 숙소_복귀_시간을_파싱한다() {
        respondText("{\"days\":[[{\"id\":\"g:1\"}]],\"returnMinutes\":[30]}");
        assertEquals(List.of(30), client.generate("p").returnMinutes());
    }

    @Test
    void JSON이_아니면_예외() {
        respondText("hello");
        var ex = assertThrows(IllegalArgumentException.class, () -> client.generate("p"));
        assertTrue(ex.getMessage().contains("AI 일정 생성 실패"));
    }

    @Test
    void 서버오류는_한번_재시도한다() {
        server.expect(requestTo("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"))
                .andRespond(withStatus(HttpStatus.SERVICE_UNAVAILABLE));
        respondText("{\"days\":[[{\"id\":\"g:1\"}]],\"excluded\":[]}");
        assertEquals("g:1", client.generate("p").days().get(0).get(0).id());
        server.verify();
    }

    @Test
    void HTTP오류는_상태코드만_노출한다() {
        server.expect(requestTo("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"))
                .andRespond(withStatus(HttpStatus.TOO_MANY_REQUESTS).body("API key expired").contentType(MediaType.TEXT_PLAIN));
        var ex = assertThrows(IllegalArgumentException.class, () -> client.generate("p"));
        assertTrue(ex.getMessage().contains("AI 일정 생성 실패") && ex.getMessage().contains("429"));
        assertFalse(ex.getMessage().contains("expired"));
    }
}
