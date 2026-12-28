package org.example.schedule.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

@Service
public class GeminiClient {

    private static final String URL = "https://generativelanguage.googleapis.com/v1beta/models/%s:generateContent";
    private static final Map<String, Object> STR = Map.of("type", "STRING");
    private static final Map<String, Object> INT = Map.of("type", "INTEGER");
    private static final Map<String, Object> SCHEMA = Map.of("type", "OBJECT", "properties", Map.of(
            "days", Map.of("type", "ARRAY", "items", Map.of("type", "ARRAY", "items", Map.of(
                    "type", "OBJECT",
                    "properties", Map.of("id", STR, "travelMinutes", INT, "travelNote", STR),
                    "required", List.of("id")))),
            "returnMinutes", Map.of("type", "ARRAY", "items", INT),
            "excluded", Map.of("type", "ARRAY", "items", Map.of(
                    "type", "OBJECT",
                    "properties", Map.of("id", STR, "reason", STR),
                    "required", List.of("id")))));

    private final RestTemplate restTemplate;
    private final ObjectMapper objectMapper = new ObjectMapper().configure(com.fasterxml.jackson.databind.DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);

    @Value("${gemini.api.key:}")
    private String configuredApiKey;

    @Value("${gemini.model:gemini-3.5-flash}")
    private String model;

    // 생성자가 둘이면 Spring은 인자 없는 생성자를 쓴다 (RestTemplate 받는 쪽은 테스트용)
    public GeminiClient() {
        this(new RestTemplate());
    }

    GeminiClient(RestTemplate restTemplate) {
        this.restTemplate = restTemplate;
    }

    public ScheduleValidator.Plan generate(String prompt) {
        String env = System.getenv("GEMINI_API_KEY");
        String key = env != null && !env.isBlank() ? env.trim() : configuredApiKey == null ? "" : configuredApiKey.trim();
        if (key.isBlank()) {
            throw new IllegalArgumentException("GEMINI API 키가 설정되지 않았습니다. .env의 GEMINI_API_KEY를 확인해주세요.");
        }
        HttpHeaders headers = new HttpHeaders();
        headers.set("x-goog-api-key", key);
        Map<String, Object> body = Map.of(
                "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
                "generationConfig", Map.of("responseMimeType", "application/json", "responseSchema", SCHEMA));
        try {
            HttpEntity<?> request = new HttpEntity<>(body, headers);
            String raw;
            try {
                raw = restTemplate.postForObject(URL.formatted(model), request, String.class);
            } catch (org.springframework.web.client.HttpServerErrorException e) {
                raw = restTemplate.postForObject(URL.formatted(model), request, String.class); // 503 과부하가 잦아 한 번만 재시도
            }
            JsonNode res = objectMapper.readTree(raw);
            String text = res.at("/candidates/0/content/parts/0/text").asText();
            return objectMapper.readValue(text, ScheduleValidator.Plan.class);
        } catch (Exception e) {
            // 원문 오류(API 키 만료 등)가 프런트의 로그아웃 판별에 걸리지 않도록 고정 문구만 노출
            throw new IllegalArgumentException(e instanceof org.springframework.web.client.RestClientResponseException r
                    ? "AI 일정 생성 실패 (HTTP " + r.getStatusCode().value() + ")"
                    : "AI 일정 생성 실패: 응답을 처리하지 못했습니다.");
        }
    }
}
