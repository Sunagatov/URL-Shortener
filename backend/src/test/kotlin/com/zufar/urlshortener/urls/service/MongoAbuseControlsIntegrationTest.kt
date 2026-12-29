package com.zufar.urlshortener.urls.service

import com.mongodb.ConnectionString
import com.zufar.urlshortener.analytics.entity.DeviceType
import com.zufar.urlshortener.analytics.entity.EventType
import com.zufar.urlshortener.analytics.entity.SourceType
import com.zufar.urlshortener.analytics.entity.UrlVisitEvent
import com.zufar.urlshortener.analytics.service.AccountAnalyticsQueryService
import com.zufar.urlshortener.analytics.service.AnalyticsAggregationService
import com.zufar.urlshortener.analytics.service.AnalyticsCsvExportService
import com.zufar.urlshortener.analytics.service.UrlAnalyticsQueryService
import com.mongodb.client.MongoClient
import com.mongodb.client.MongoClients
import com.zufar.urlshortener.urls.entity.UrlMapping
import com.zufar.urlshortener.urls.entity.UrlQuotaBucket
import com.zufar.urlshortener.urls.repository.UrlRepository
import org.junit.jupiter.api.*
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable
import org.springframework.data.mongodb.core.MongoTemplate
import org.springframework.data.mongodb.repository.support.MongoRepositoryFactory
import java.time.Instant
import java.util.UUID
import java.util.concurrent.Callable
import java.util.concurrent.Executors
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

/** Run against a disposable loopback-only MongoDB, never the application's database. */
@EnabledIfEnvironmentVariable(named = "URL_SHORTENER_TEST_MONGO_URI", matches = ".+")
class MongoAbuseControlsIntegrationTest {
    private lateinit var client: MongoClient
    private lateinit var mongo: MongoTemplate
    private val now = Instant.parse("2026-11-05T23:59:00Z")

    @BeforeEach
    fun setup() {
        val connection = ConnectionString(System.getenv("URL_SHORTENER_TEST_MONGO_URI"))
        require(connection.hosts.all { it.startsWith("127.0.0.1:") } && connection.database == null)
        client = MongoClients.create(connection)
        mongo = MongoTemplate(client, "shortener_abuse_test_${UUID.randomUUID().toString().replace("-", "")}")
    }

    @AfterEach
    fun cleanup() {
        mongo.db.drop()
        client.close()
    }

    @Test
    fun `concurrent first bucket and existing bucket admissions never exceed allowance`() {
        val store = MongoUrlQuotaStore(mongo)
        val workers = Executors.newFixedThreadPool(16)
        try {
            val accepted = workers.invokeAll((1..100).map { Callable { store.tryReserve("global", 7, now) } })
                .count { it.get() }
            assertEquals(7, accepted)
            assertEquals(7, mongo.findById("global", UrlQuotaBucket::class.java)!!.admissions.size)
            assertFalse(MongoUrlQuotaStore(mongo).tryReserve("global", 7, now.plusSeconds(1)))
        } finally {
            workers.shutdownNow()
        }
    }

    @Test
    fun `midnight restart and link deletion do not refund rolling allowance`() {
        val store = MongoUrlQuotaStore(mongo)
        assertTrue(store.tryReserve("creator:one", 1, now))
        mongo.dropCollection("url_mappings")
        assertFalse(MongoUrlQuotaStore(mongo).tryReserve("creator:one", 1, now.plusSeconds(120)))
        assertTrue(store.tryReserve("creator:one", 1, now.plusSeconds(86401)))
        assertEquals(1, mongo.findById("creator:one", UrlQuotaBucket::class.java)!!.admissions.size)
    }

    @Test
    fun `owner writes cannot change a reused alias or an inactive link`() {
        val repository = MongoRepositoryFactory(mongo).getRepository(UrlRepository::class.java)
        val original = mapping()
        for (replacement in listOf(
            original.copy(userId = "different-owner"),
            original.copy(createdAt = now.plusSeconds(1)),
            original.copy(expirationDate = now),
            original.copy(disabled = true)
        )) {
            mongo.save(replacement)
            assertEquals(0L, repository.updateDestination(original, now, "https://other.example", "other.example", false, null))
            assertEquals(0L, repository.deleteOwnedActive(original, now))
            assertEquals(replacement, repository.findById(original.urlHash).orElseThrow())
        }
        mongo.save(original)
        assertEquals(1L, repository.deleteOwnedActive(original, now))
        assertFalse(repository.existsById(original.urlHash))
    }

    @Test
    fun `destination updates preserve moderation warnings and do not resurrect disabled links`() {
        val repository = MongoRepositoryFactory(mongo).getRepository(UrlRepository::class.java)
        mongo.insert(mapping().copy(safetyInterstitialRequired = true, safetyInterstitialReason = "abuse_reported"))
        assertEquals(1L, repository.updateDestination(mapping(), now, "https://other.example/path", "other.example", false, null))
        val updated = repository.findById("abc12345").orElseThrow()
        assertEquals("https://other.example/path", updated.originalUrl)
        assertEquals(29, updated.clickCount)
        assertTrue(updated.safetyInterstitialRequired)
        assertEquals("abuse_reported", updated.safetyInterstitialReason)
        assertEquals(0L, repository.updateDestination(mapping(), now, "https://other.example/path", "other.example", false, null))

        mongo.save(updated.copy(disabled = true, disabledReason = "moderator"))
        assertEquals(0L, repository.updateDestination(mapping(), now, "https://bypass.example", "bypass.example", false, null))
        assertEquals(0L, repository.requireSafetyInterstitial(mapping()))
        assertEquals("moderator", repository.findById("abc12345").orElseThrow().disabledReason)
    }

    @Test
    fun `ordinary destination changes can clear obsolete destination warnings`() {
        val repository = MongoRepositoryFactory(mongo).getRepository(UrlRepository::class.java)
        mongo.insert(mapping().copy(safetyInterstitialRequired = true, safetyInterstitialReason = "http_destination"))
        assertEquals(1L, repository.updateDestination(mapping(), now, "https://safe.example", "safe.example", false, null))
        assertFalse(repository.findById("abc12345").orElseThrow().safetyInterstitialRequired)
    }

    @Test
    fun `moderation and validation writes require the original mapping including anonymous links`() {
        val repository = MongoRepositoryFactory(mongo).getRepository(UrlRepository::class.java)
        val current = mongo.insert(mapping().copy(userId = null))
        for (stale in listOf(current.copy(createdAt = now.minusMillis(1)), mapping())) {
            assertEquals(0L, repository.disable(stale, "review", now))
            assertEquals(0L, repository.requireSafetyInterstitial(stale))
            assertEquals(0L, repository.disableInvalidDestination(stale, now))
        }
        assertEquals(1L, repository.requireSafetyInterstitial(current))
        assertEquals(1L, repository.disable(current, "review", now))
    }

    @Test
    fun `disabling a link preserves later destination edits counters and warning evidence`() {
        val repository = MongoRepositoryFactory(mongo).getRepository(UrlRepository::class.java)
        mongo.insert(mapping())
        repository.updateDestination(mapping(), now, "https://new.example", "new.example", true, "abuse_reported")
        UrlVisitCounterService(mongo, java.time.Clock.fixed(now, java.time.ZoneOffset.UTC))
            .incrementVisitCounters("abc12345", "owner", now, true)

        assertEquals(1L, repository.disable(mapping(), "moderator", now))

        val disabled = repository.findById("abc12345").orElseThrow()
        assertTrue(disabled.disabled)
        assertEquals("https://new.example", disabled.originalUrl)
        assertEquals(30, disabled.clickCount)
        assertEquals(1, disabled.qrScanCount)
        assertEquals("abuse_reported", disabled.safetyInterstitialReason)
        assertEquals("moderator", disabled.disabledReason)
    }

    @Test
    fun `invalid redirect snapshot cannot disable a repaired URL or recreate a deleted link`() {
        val repository = MongoRepositoryFactory(mongo).getRepository(UrlRepository::class.java)
        mongo.insert(mapping())
        repository.updateDestination(mapping(), now, "https://repaired.example", "repaired.example", false, null)

        assertEquals(0L, repository.disableInvalidDestination(mapping(), now))
        assertFalse(repository.findById("abc12345").orElseThrow().disabled)
        assertEquals(1L, repository.disableInvalidDestination(mapping().copy(originalUrl = "https://repaired.example"), now))
        assertEquals(29, repository.findById("abc12345").orElseThrow().clickCount)

        repository.deleteById("abc12345")
        assertEquals(0L, repository.disable(mapping(), "moderator", now))
        assertEquals(0L, repository.disableInvalidDestination(mapping().copy(originalUrl = "https://repaired.example"), now))
        assertFalse(repository.existsById("abc12345"))
    }

    @Test
    fun `reused aliases isolate reports exports and late counters by ownership and link lifetime`() {
        val current = mongo.insert(mapping())
        val from = now.minusSeconds(60)
        val to = now.plusSeconds(60)
        fun visit(owner: String?, time: Instant, city: String) {
            mongo.insert(UrlVisitEvent(
                urlHash = current.urlHash, userId = owner, occurredAt = time, city = city,
                eventType = EventType.LINK_CLICK, sourceType = SourceType.REDIRECT,
                referrerRaw = null, referrerDomain = null, referrerCategory = null, countryCode = null,
                deviceType = DeviceType.DESKTOP, browser = null, browserVersionMajor = null,
                operatingSystem = null, operatingSystemVersionMajor = null, ipHash = city,
                userAgentHash = null, isBot = false, botCategory = null
            ))
        }
        visit("owner", from, "Earlier")
        visit("former", now, "Unrelated")
        visit(null, now, "Anonymous")
        visit("owner", now, "Current")

        val aggregation = AnalyticsAggregationService(mongo)
        val queries = UrlAnalyticsQueryService(aggregation)
        val summary = queries.summary(current, from, to, "UTC", false, null)
        assertEquals(1L, summary.metrics.totalClicks)
        assertEquals(1L, summary.metrics.clicksInRange)
        assertEquals(1L, summary.metrics.estimatedUniqueVisitors)
        assertEquals(1L, queries.timeseries(current, from, to, "UTC", false, null).points.sumOf { it.count })
        assertEquals(1L, queries.breakdown(current, from, to, "devices", false, 5, null).items.single().count)
        val csv = AnalyticsCsvExportService(mongo).exportUrlEvents(current, from, to, false, null)
        assertTrue(csv.trim().lines().drop(1).single().contains("Current"))

        val account = AccountAnalyticsQueryService(mongo, aggregation)
        val former = account.topLinks("former", from, to, false, 5, null).items.single()
        assertEquals(1L, former.clicksInRange)
        assertEquals("", former.originalUrl)
        assertEquals("", former.shortUrl)

        val mixed = account.topLinks("owner", from, to, false, 5, null).items.single()
        assertEquals(2L, mixed.clicksInRange)
        assertEquals("", mixed.shortUrl)
        val active = account.topLinks("owner", now, to, false, 5, null).items.single()
        assertEquals(current.originalUrl, active.originalUrl)

        val counters = UrlVisitCounterService(mongo, java.time.Clock.fixed(now, java.time.ZoneOffset.UTC))
        counters.incrementVisitCounters(current.urlHash, "former", now, true)
        counters.incrementVisitCounters(current.urlHash, "owner", from, true)
        assertEquals(current.clickCount, mongo.findById(current.urlHash, UrlMapping::class.java)!!.clickCount)
    }

    private fun mapping() = UrlMapping("abc12345", "https://zuf.uk/abc12345", "https://example.com",
        clickCount = 29, createdAt = now, expirationDate = now.plusSeconds(86400),
        requestIp = null, userAgent = null, userId = "owner")
}
