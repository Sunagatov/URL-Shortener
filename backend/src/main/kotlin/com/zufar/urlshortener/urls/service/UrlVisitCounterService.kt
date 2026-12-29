package com.zufar.urlshortener.urls.service

import com.zufar.urlshortener.urls.entity.UrlMapping
import org.springframework.data.mongodb.core.MongoTemplate
import org.springframework.data.mongodb.core.query.Criteria
import org.springframework.data.mongodb.core.query.Query
import org.springframework.data.mongodb.core.query.Update
import org.springframework.stereotype.Service
import java.time.Clock
import java.time.Instant

@Service
class UrlVisitCounterService(
    private val mongoTemplate: MongoTemplate,
    private val clock: Clock
) {

    fun incrementVisitCounters(urlHash: String, userId: String?, createdAt: Instant, qrScan: Boolean) {
        // The queued visit can finish after deletion and reuse of this alias.
        val query = Query.query(
            Criteria.where("_id").`is`(urlHash).and("userId").`is`(userId).and("createdAt").`is`(createdAt)
        )
        val update = Update().inc("clickCount", 1)
        if (qrScan) {
            update.inc("qrScanCount", 1)
            update.set("lastQrScannedAt", Instant.now(clock))
        }
        mongoTemplate.updateFirst(query, update, UrlMapping::class.java)
    }
}
