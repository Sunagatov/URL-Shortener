package com.zufar.urlshortener.shared.web

import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.content
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.header
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status

@SpringBootTest
@AutoConfigureMockMvc
class RequestValidationIntegrationTest {

    @Autowired
    private lateinit var mockMvc: MockMvc

    @Test
    fun `wrong method preserves Allow even if the client cannot accept JSON`() {
        mockMvc.perform(get("/api/v1/auth/signin").accept(MediaType.TEXT_PLAIN))
            .andExpect(status().isMethodNotAllowed)
            .andExpect(header().string("Allow", "POST"))
            .andExpect(content().string(""))
    }

    @Test
    fun `wrong method preserves the allowed methods and API error format`() {
        mockMvc.perform(get("/api/v1/auth/signin"))
            .andExpect(status().isMethodNotAllowed)
            .andExpect(header().string("Allow", "POST"))
            .andExpect(jsonPath("$.code").value("METHOD_NOT_ALLOWED"))
            .andExpect(jsonPath("$.status").value(405))
            .andExpect(jsonPath("$.path").value("/api/v1/auth/signin"))
    }

    @Test
    fun `unsupported content type reports supported media instead of a server error`() {
        mockMvc.perform(post("/api/v1/urls").contentType(MediaType.TEXT_PLAIN).content("invalid"))
            .andExpect(status().isUnsupportedMediaType)
            .andExpect(header().string("Accept", "application/json"))
            .andExpect(jsonPath("$.code").value("UNSUPPORTED_MEDIA_TYPE"))
    }

    @Test
    fun `unacceptable response type does not force a JSON response`() {
        mockMvc.perform(post("/api/v1/urls").contentType(MediaType.APPLICATION_JSON)
            .accept(MediaType.IMAGE_PNG).content("{}"))
            .andExpect(status().isNotAcceptable)
    }

    @Test
    fun `missing documentation returns a structured 404 instead of 500`() {
        mockMvc.perform(get("/api/v1/docs/missing-page").servletPath("/api/v1/docs/missing-page"))
            .andExpect(status().isNotFound)
            .andExpect(jsonPath("$.code").value("RESOURCE_NOT_FOUND"))
    }

    @Test
    fun `Google login requires a valid PKCE verifier before exchanging any code`() {
        for (body in listOf("""{"code":"unbound"}""", """{"code":"unbound","codeVerifier":"short"}""")) {
            mockMvc.perform(post("/api/v1/auth/google").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest)
        }
    }

    @Test
    fun `invalid shorten url request returns 400 instead of 500`() {
        mockMvc.perform(
            post("/api/v1/urls")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"originalUrl":"","daysCount":0}""")
        )
            .andExpect(status().isBadRequest)
            .andExpect(jsonPath("$.errorMessage").exists())
    }

    @Test
    fun `missing refresh token field returns 400 instead of 500`() {
        mockMvc.perform(
            post("/api/v1/auth/refresh-token")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{}")
        )
            .andExpect(status().isBadRequest)
            .andExpect(jsonPath("$.errorMessage").value("Required request field is missing"))
    }

    @Test
    fun `wrong type refresh token field returns 400 with invalid type message`() {
        mockMvc.perform(
            post("/api/v1/auth/refresh-token")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"refreshToken":{}}""")
        )
            .andExpect(status().isBadRequest)
            .andExpect(jsonPath("$.errorMessage").value("Request field has an invalid value or type"))
    }

    @Test
    fun `wrong type days count field returns 400 with invalid type message`() {
        mockMvc.perform(
            post("/api/v1/urls")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""{"originalUrl":"https://a.com","daysCount":"abc"}""")
        )
            .andExpect(status().isBadRequest)
            .andExpect(jsonPath("$.errorMessage").value("Request field has an invalid value or type"))
    }

    @Test
    fun `invalid frontend log level returns 400 instead of 500`() {
        mockMvc.perform(
            post("/api/v1/frontend/logs")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """
                    {
                      "level":"fatal",
                      "message":"frontend.runtime.window_error",
                      "runtime":"browser",
                      "sessionId":"session-123",
                      "timestamp":"2026-04-30T13:00:00Z"
                    }
                    """.trimIndent()
                )
        )
            .andExpect(status().isBadRequest)
            .andExpect(jsonPath("$.errorMessage").value("Log level must be one of debug, info, warn, or error"))
    }

    @Test
    fun `invalid frontend log timestamp returns 400 instead of 500`() {
        mockMvc.perform(
            post("/api/v1/frontend/logs")
                .contentType(MediaType.APPLICATION_JSON)
                .content(
                    """
                    {
                      "level":"warn",
                      "message":"frontend.runtime.window_error",
                      "runtime":"browser",
                      "sessionId":"session-123",
                      "timestamp":"not-a-timestamp"
                    }
                    """.trimIndent()
                )
        )
            .andExpect(status().isBadRequest)
            .andExpect(jsonPath("$.errorMessage").value("Timestamp must be a valid ISO-8601 instant"))
    }
}
