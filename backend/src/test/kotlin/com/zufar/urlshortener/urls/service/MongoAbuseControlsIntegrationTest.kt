package com.zufar.urlshortener.urls.service

import com.mongodb.ConnectionString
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
        assertEquals(0L, repository.requireSafetyInterstitial("abc12345"))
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
    fun `disabling a link preserves later destination edits counters and warning evidence`() {
        val repository = MongoRepositoryFactory(mongo).getRepository(UrlRepository::class.java)
        mongo.insert(mapping())
        repository.updateDestination(mapping(), now, "https://new.example", "new.example", true, "abuse_reported")
        UrlVisitCounterService(mongo, java.time.Clock.fixed(now, java.time.ZoneOffset.UTC))
            .incrementVisitCounters("abc12345", true)

        assertEquals(1L, repository.disable("abc12345", "moderator", now))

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

        assertEquals(0L, repository.disableInvalidDestination("abc12345", "https://example.com", now))
        assertFalse(repository.findById("abc12345").orElseThrow().disabled)
        assertEquals(1L, repository.disableInvalidDestination("abc12345", "https://repaired.example", now))
        assertEquals(29, repository.findById("abc12345").orElseThrow().clickCount)

        repository.deleteById("abc12345")
        assertEquals(0L, repository.disable("abc12345", "moderator", now))
        assertEquals(0L, repository.disableInvalidDestination("abc12345", "https://repaired.example", now))
        assertFalse(repository.existsById("abc12345"))
    }

    private fun mapping() = UrlMapping("abc12345", "https://zuf.uk/abc12345", "https://example.com",
        clickCount = 29, createdAt = now, expirationDate = now.plusSeconds(86400),
        requestIp = null, userAgent = null, userId = "owner")
}
