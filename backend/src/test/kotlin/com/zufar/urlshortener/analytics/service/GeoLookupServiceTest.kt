package com.zufar.urlshortener.analytics.service

import io.micrometer.core.instrument.simple.SimpleMeterRegistry
import org.junit.jupiter.api.Assertions.*
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import java.nio.file.Path

class GeoLookupServiceTest {
    @TempDir lateinit var temporary: Path

    @Test
    fun `valid database enriches country and city and reports its actual build date`() {
        val registry = SimpleMeterRegistry()
        val database = javaClass.getResource("/geoip/GeoIP2-City-Test.mmdb")!!
        val service = GeoLookupService(Path.of(database.toURI()).toString(), registry)
        try {
            val result = service.lookup("81.2.69.160")
            assertEquals("GB", result.countryCode)
            assertEquals("London", result.city)
            assertEquals(1.0, registry.get("analytics.geoip.database.available").gauge().value())
            assertTrue(registry.get("analytics.geoip.database.build.epoch.seconds").gauge().value() > 0)
            assertEquals(GeoInfo(null, null), service.lookup(null))
            assertEquals(GeoInfo(null, null), service.lookup("127.0.0.1"))
        } finally { service.close() }
    }

    @Test
    fun `missing or corrupt database preserves link service but exposes unavailable enrichment`() {
        val corrupt = temporary.resolve("corrupt.mmdb").toFile().apply { writeText("not a database") }
        for (path in listOf(temporary.resolve("missing.mmdb").toString(), corrupt.path)) {
            val registry = SimpleMeterRegistry()
            val service = GeoLookupService(path, registry)
            assertEquals(GeoInfo(null, null), service.lookup("81.2.69.160"))
            assertEquals(0.0, registry.get("analytics.geoip.database.available").gauge().value())
            assertEquals(0.0, registry.get("analytics.geoip.database.build.epoch.seconds").gauge().value())
            service.close()
        }
    }
}
