package com.zufar.urlshortener.health.controller

import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import io.micrometer.core.instrument.simple.SimpleMeterRegistry
import java.net.UnknownHostException
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import org.bson.Document
import org.mockito.kotlin.any
import org.mockito.kotlin.mock
import org.mockito.kotlin.verifyNoInteractions
import org.mockito.kotlin.whenever
import org.slf4j.LoggerFactory
import org.springframework.data.mongodb.core.DbCallback
import org.springframework.data.mongodb.core.MongoTemplate
import org.springframework.dao.DataAccessResourceFailureException
import org.springframework.http.HttpStatus

class HealthControllerTest {
    private val mongo = mock<MongoTemplate>()
    private val metrics = SimpleMeterRegistry()
    private val controller = HealthController(mongo, metrics)

    @Test
    fun `readiness exposes a zero baseline so monitoring sees the first failure`() {
        val reasons = metrics.find("readiness.database.failures").counters()
            .associate { it.id.getTag("reason") to it.count() }
        assertEquals(setOf("unhealthy_response", "dns", "authentication", "timeout", "connection", "unexpected"), reasons.keys)
        assertTrue(reasons.values.all { it == 0.0 })
        verifyNoInteractions(mongo)
    }

    @Test
    fun `readiness fails without a successful database ping`() {
        val response = controller.readiness()
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, response.statusCode)
        assertEquals("DOWN", response.body?.status)
        assertEquals(1.0, metrics.get("readiness.database.failures").tag("reason", "unhealthy_response").counter().count())
    }

    @Test
    fun `health remains independent of database`() {
        val beforeCall = System.currentTimeMillis()
        val response = controller.health()
        assertEquals("UP", response.body?.status)
        assertTrue(response.body!!.timestamp >= beforeCall)
        verifyNoInteractions(mongo)
    }

    @Test
    fun `wrapped DNS failure is diagnosed once without exposing provider details and recovery resets state`() {
        val secret = "sensitive-provider-host-and-password"
        val error = DataAccessResourceFailureException(secret, UnknownHostException(secret))
        whenever(mongo.execute(any<DbCallback<Document>>())).thenThrow(error).thenThrow(error)
            .thenReturn(Document("ok", 1)).thenThrow(error)
        val logger = LoggerFactory.getLogger(HealthController::class.java) as Logger
        val appender = ListAppender<ILoggingEvent>().apply { start() }
        logger.addAppender(appender)
        try {
            assertEquals("DOWN", controller.readiness().body?.status)
            controller.readiness()
            assertEquals("UP", controller.readiness().body?.status)
            controller.readiness()
            val failures = appender.list.filter { it.formattedMessage.startsWith("readiness_database_failed") }
            assertEquals(2, failures.size)
            assertTrue(failures.all { "reason=dns" in it.formattedMessage })
            assertFalse(appender.list.any { secret in it.formattedMessage || it.throwableProxy != null })
            assertEquals(3.0, metrics.get("readiness.database.failures").tag("reason", "dns").counter().count())
            assertEquals(1L, metrics.get("readiness.database.check").tag("outcome", "success").timer().count())
        } finally {
            logger.detachAppender(appender)
        }
    }
}
