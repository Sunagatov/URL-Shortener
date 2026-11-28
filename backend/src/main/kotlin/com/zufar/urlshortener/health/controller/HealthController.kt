package com.zufar.urlshortener.health.controller

import com.zufar.urlshortener.health.dto.HealthStatusResponse
import com.zufar.urlshortener.shared.web.ApplicationRoutes
import java.util.concurrent.TimeUnit
import org.bson.Document
import org.springframework.data.mongodb.core.MongoTemplate
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

private const val HEALTHY_STATUS = "UP"

@RestController
@RequestMapping(ApplicationRoutes.HEALTH_BASE_PATH)
class HealthController(private val mongo: MongoTemplate) {

    @GetMapping
    fun health(): ResponseEntity<HealthStatusResponse> =
        ResponseEntity.ok(
            HealthStatusResponse(
                status = HEALTHY_STATUS,
                timestamp = System.currentTimeMillis()
            )
        )

    @GetMapping("/readiness")
    fun readiness(): ResponseEntity<HealthStatusResponse> {
        val result = runCatching {
            mongo.execute { database ->
                database.withTimeout(2, TimeUnit.SECONDS).runCommand(Document("ping", 1))
            }
        }.getOrNull()
        val status = if ((result?.get("ok") as? Number)?.toInt() == 1) {
            HttpStatus.OK
        } else {
            HttpStatus.SERVICE_UNAVAILABLE
        }
        return ResponseEntity.status(status).body(
            HealthStatusResponse(if (status == HttpStatus.OK) "UP" else "DOWN", System.currentTimeMillis())
        )
    }
}
