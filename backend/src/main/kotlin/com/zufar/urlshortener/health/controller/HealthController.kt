package com.zufar.urlshortener.health.controller

import com.mongodb.MongoSecurityException
import com.mongodb.MongoSocketException
import com.mongodb.MongoTimeoutException
import com.zufar.urlshortener.health.dto.HealthStatusResponse
import com.zufar.urlshortener.shared.web.ApplicationRoutes
import io.micrometer.core.instrument.MeterRegistry
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import org.bson.Document
import org.slf4j.LoggerFactory
import org.springframework.data.mongodb.core.MongoTemplate
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

private const val HEALTHY_STATUS = "UP"

@RestController
@RequestMapping(ApplicationRoutes.HEALTH_BASE_PATH)
class HealthController(private val mongo: MongoTemplate, private val metrics: MeterRegistry) {
    private val log = LoggerFactory.getLogger(javaClass)
    private val previousOutcome = AtomicReference("success")

    @GetMapping
    fun health(): ResponseEntity<HealthStatusResponse> =
        ResponseEntity.ok(HealthStatusResponse(HEALTHY_STATUS, System.currentTimeMillis()))

    @GetMapping("/readiness")
    fun readiness(): ResponseEntity<HealthStatusResponse> {
        val started = System.nanoTime()
        val result = runCatching {
            mongo.execute { database ->
                database.withTimeout(2, TimeUnit.SECONDS).runCommand(Document("ping", 1))
            }
        }
        val healthy = (result.getOrNull()?.get("ok") as? Number)?.toInt() == 1
        val outcome = if (healthy) "success" else failureCategory(result.exceptionOrNull())
        val duration = System.nanoTime() - started
        metrics.timer("readiness.database.check", "outcome", outcome).record(duration, TimeUnit.NANOSECONDS)
        if (!healthy) metrics.counter("readiness.database.failures", "reason", outcome).increment()
        // Log category changes rather than repeating identical outage records each poll.
        // Exception messages/stack traces can contain database hosts and credentials.
        if (previousOutcome.getAndSet(outcome) != outcome) {
            if (healthy) log.info("readiness_database_recovered durationMs={}", duration / 1_000_000)
            else log.warn("readiness_database_failed reason={} durationMs={}", outcome, duration / 1_000_000)
        }
        return ResponseEntity.status(if (healthy) HttpStatus.OK else HttpStatus.SERVICE_UNAVAILABLE).body(
            HealthStatusResponse(if (healthy) HEALTHY_STATUS else "DOWN", System.currentTimeMillis())
        )
    }

    private fun failureCategory(error: Throwable?): String {
        if (error == null) return "unhealthy_response"
        val causes = generateSequence(error) { it.cause }.take(16).toList()
        return when {
            causes.any { it is UnknownHostException } -> "dns"
            causes.any { it is MongoSecurityException } -> "authentication"
            causes.any { it is MongoTimeoutException || it is SocketTimeoutException } -> "timeout"
            causes.any { it is MongoSocketException || it is java.net.ConnectException } -> "connection"
            else -> "unexpected"
        }
    }
}
