
package com.foodsaver;

import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

@Service
public class GeminiService {

    private final RestClient restClient;
    private final String apiKey;

    public GeminiService(
            @Value("${GROQ_API_KEY}") String apiKey) {

        this.apiKey = apiKey;

        this.restClient = RestClient.builder()
            .baseUrl("https://api.groq.com/openai/v1")
            .defaultHeader(
                HttpHeaders.CONTENT_TYPE,
                MediaType.APPLICATION_JSON_VALUE
            )
            .build();
    }

    public String askGemini(String prompt) {

        Map<String, Object> requestBody = Map.of(
            "model", "openai/gpt-oss-20b",
            "messages", List.of(
                Map.of(
                    "role", "user",
                    "content", prompt
                )
            )
        );

        Map<String, Object> response = restClient.post()
            .uri("/chat/completions")
            .header(
                HttpHeaders.AUTHORIZATION,
                "Bearer " + apiKey
            )
            .body(requestBody)
            .retrieve()
            .body(new ParameterizedTypeReference<Map<String, Object>>() {});

        if (response == null) {
            throw new RuntimeException("Groq returned an empty response.");
        }

        Object choicesObject = response.get("choices");

        if (!(choicesObject instanceof List<?> choices) || choices.isEmpty()) {
            throw new RuntimeException("Groq returned no response choices.");
        }

        Object firstChoice = choices.get(0);

        if (!(firstChoice instanceof Map<?, ?> choice)) {
            throw new RuntimeException("Invalid Groq response.");
        }

        Object messageObject = choice.get("message");

        if (!(messageObject instanceof Map<?, ?> message)) {
            throw new RuntimeException("Groq returned no message.");
        }

        Object content = message.get("content");

        if (!(content instanceof String answer) || answer.isBlank()) {
            throw new RuntimeException("Groq returned an empty answer.");
        }

        return answer;
    }
}
