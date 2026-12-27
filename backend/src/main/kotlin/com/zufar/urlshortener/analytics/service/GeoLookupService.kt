package com.zufar.urlshortener.analytics.service

import com.maxmind.geoip2.DatabaseReader
import org.slf4j.LoggerFactory
import org.springframework.stereotype.Service
import org.springframework.beans.factory.annotation.Value
import io.micrometer.core.instrument.MeterRegistry
import jakarta.annotation.PreDestroy
import java.io.File
import java.net.InetAddress

data class GeoInfo(
    val countryCode: String?,
    val city: String?
)

@Service
class GeoLookupService(
    @Value("\${GEOIP_DB_PATH:/opt/geoip/GeoLite2-City.mmdb}") private val dbPath: String,
    registry: MeterRegistry
) {

    private val log = LoggerFactory.getLogger(GeoLookupService::class.java)
    private val reader: DatabaseReader? = initReader()

    init {
        registry.gauge("analytics.geoip.database.available", this) { if (it.reader == null) 0.0 else 1.0 }
        registry.gauge("analytics.geoip.database.build.epoch.seconds", this) { it.reader?.metadata()?.buildEpoch()?.toDouble() ?: 0.0 }
    }

    @PreDestroy
    fun close() { reader?.close() }

    fun lookup(ip: String?): GeoInfo {
        if (ip.isNullOrBlank() || reader == null) return GeoInfo(null, null)

        return try {
            val address = InetAddress.getByName(ip)
            val response = reader.city(address)
            GeoInfo(
                countryCode = response.country()?.isoCode(),
                city = response.city()?.name()
            )
        } catch (_: Exception) {
            GeoInfo(null, null)
        }
    }

    private fun initReader(): DatabaseReader? {
        val file = File(dbPath)
        if (!file.exists()) {
            log.warn("GeoIP database not found at {}. Geo lookup disabled.", dbPath)
            return null
        }
        return try {
            file.inputStream().use { DatabaseReader.Builder(it).build() }
        } catch (e: Exception) {
            log.warn("Failed to load GeoIP database: {}. Geo lookup disabled.", e.message)
            null
        }
    }
}
