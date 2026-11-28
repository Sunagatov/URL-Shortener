package com.zufar.urlshortener.health.controller

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import org.mockito.kotlin.mock
import org.springframework.http.HttpStatus

class HealthControllerTest {

    @Test
    fun `readiness fails without a successful database ping`() {
        val response = HealthController(mock()).readiness()
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, response.statusCode)
        assertEquals("DOWN", response.body?.status)
    }

    @Test
    fun `health returns typed up status response`() {
        val beforeCall = System.currentTimeMillis()

        val response = HealthController(mock()).health()

        val body = response.body
        requireNotNull(body)
        assertEquals("UP", body.status)
        assertTrue(body.timestamp >= beforeCall)
    }
}
