package com.zufar.urlshortener.urls.service

import com.zufar.urlshortener.auth.service.user.AuthenticatedUserContextService
import com.zufar.urlshortener.urls.entity.UrlMapping
import com.zufar.urlshortener.urls.repository.UrlRepository
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.junit.jupiter.api.extension.ExtendWith
import org.mockito.Mock
import org.mockito.junit.jupiter.MockitoExtension
import org.mockito.kotlin.any
import org.mockito.kotlin.argumentCaptor
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever
import org.springframework.security.access.AccessDeniedException
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset
import java.util.Optional
import kotlin.test.assertEquals

@ExtendWith(MockitoExtension::class)
class UrlUpdateTest {

    @Mock private lateinit var urlRepository: UrlRepository
    @Mock private lateinit var urlValidator: UrlValidator
    @Mock private lateinit var authenticatedUserContext: AuthenticatedUserContextService
    private val clock: Clock = Clock.fixed(Instant.parse("2024-01-01T10:15:30Z"), ZoneOffset.UTC)

    private fun service() = UrlManagementService(
        urlRepository = urlRepository,
        urlValidator = urlValidator,
        authenticatedUserIdProvider = authenticatedUserContext,
        urlMappingAccessService = UrlMappingAccessService(urlRepository, authenticatedUserContext, clock),
        urlCreationProtectionService = testUrlCreationProtectionService(urlRepository),
        auditLogService = testAuditLogService(),
        baseUrl = "https://localhost:8080",
        defaultExpirationDays = 365,
        maxCodeGenerationAttempts = 10,
        maxPageSize = 100,
        clock = clock,
        expirationReminderPolicy = org.mockito.kotlin.mock()
    )

    @Test
    fun `destination updates persist the normalized host and URL`() {
        val mapping = activeMapping()
        val canonical = "https://xn--bcher-kva.de/a?x=%2F#Part"
        whenever(urlRepository.findByUrlHash("abc12345")).thenReturn(Optional.of(mapping), Optional.of(mapping.copy(originalUrl = canonical)))
        whenever(authenticatedUserContext.requireAuthenticatedUserId()).thenReturn("user-123")
        whenever(urlRepository.updateDestination(mapping, clock.instant(), canonical, "xn--bcher-kva.de", true, "suspicious_destination")).thenReturn(1)
        val result = service().updateOriginalUrl("abc12345", "HTTPS://BÜCHER.de/a?x=%2F#Part")
        assertEquals(canonical, result.originalUrl)
        verify(urlRepository).updateDestination(mapping, clock.instant(), canonical, "xn--bcher-kva.de", true, "suspicious_destination")
    }

    @Test
    fun `updateOriginalUrl saves new URL for owned mapping`() {
        val mapping = activeMapping()
        whenever(urlRepository.findByUrlHash("abc12345")).thenReturn(Optional.of(mapping), Optional.of(mapping.copy(originalUrl = "https://new-url.com")))
        whenever(authenticatedUserContext.requireAuthenticatedUserId()).thenReturn("user-123")
        whenever(urlRepository.updateDestination(mapping, clock.instant(), "https://new-url.com", "new-url.com", false, null)).thenReturn(1)

        val result = service().updateOriginalUrl("abc12345", "https://new-url.com")

        assertEquals("https://new-url.com", result.originalUrl)
        verify(urlRepository).updateDestination(mapping, clock.instant(), "https://new-url.com", "new-url.com", false, null)
    }

    @Test
    fun `updateOriginalUrl recomputes safety interstitial for risky destination`() {
        val mapping = activeMapping()
        whenever(urlRepository.findByUrlHash("abc12345")).thenReturn(Optional.of(mapping), Optional.of(mapping.copy(
            originalUrl = "https://93.184.216.34/login", safetyInterstitialRequired = true, safetyInterstitialReason = "ip_destination")))
        whenever(authenticatedUserContext.requireAuthenticatedUserId()).thenReturn("user-123")
        whenever(urlRepository.updateDestination(mapping, clock.instant(), "https://93.184.216.34/login", "93.184.216.34", true, "ip_destination")).thenReturn(1)

        val result = service().updateOriginalUrl("abc12345", "https://93.184.216.34/login")

        assertEquals(true, result.safetyInterstitialRequired)
        assertEquals("ip_destination", result.safetyInterstitialReason)
        verify(urlRepository).updateDestination(mapping, clock.instant(), "https://93.184.216.34/login", "93.184.216.34", true, "ip_destination")
    }

    @Test
    fun `updateOriginalUrl clears stale safety interstitial for safe authenticated destination`() {
        val mapping = activeMapping().copy(
            safetyInterstitialRequired = true,
            safetyInterstitialReason = "ip_destination"
        )
        whenever(urlRepository.findByUrlHash("abc12345")).thenReturn(Optional.of(mapping), Optional.of(mapping.copy(
            originalUrl = "https://example.org", safetyInterstitialRequired = false, safetyInterstitialReason = null)))
        whenever(authenticatedUserContext.requireAuthenticatedUserId()).thenReturn("user-123")
        whenever(urlRepository.updateDestination(mapping, clock.instant(), "https://example.org", "example.org", false, null)).thenReturn(1)

        val result = service().updateOriginalUrl("abc12345", "https://example.org")

        assertEquals(false, result.safetyInterstitialRequired)
        assertEquals(null, result.safetyInterstitialReason)
        verify(urlRepository).updateDestination(mapping, clock.instant(), "https://example.org", "example.org", false, null)
    }

    @Test
    fun `updateOriginalUrl trims whitespace from new URL`() {
        val mapping = activeMapping()
        whenever(urlRepository.findByUrlHash("abc12345")).thenReturn(Optional.of(mapping), Optional.of(mapping.copy(originalUrl = "https://new-url.com")))
        whenever(authenticatedUserContext.requireAuthenticatedUserId()).thenReturn("user-123")
        whenever(urlRepository.updateDestination(mapping, clock.instant(), "https://new-url.com", "new-url.com", false, null)).thenReturn(1)

        val result = service().updateOriginalUrl("abc12345", "  https://new-url.com  ")

        assertEquals("https://new-url.com", result.originalUrl)
    }

    @Test
    fun `saving an unchanged destination succeeds when Mongo reports zero modifications`() {
        val mapping = activeMapping().copy(targetHost = "example.com")
        whenever(urlRepository.findByUrlHash("abc12345")).thenReturn(Optional.of(mapping))
        whenever(authenticatedUserContext.requireAuthenticatedUserId()).thenReturn("user-123")
        assertEquals("https://example.com", service().updateOriginalUrl("abc12345", "https://example.com").originalUrl)
    }

    @Test
    fun `an alias reassigned during an edit never returns the new owner's data`() {
        val mapping = activeMapping()
        whenever(urlRepository.findByUrlHash(mapping.urlHash))
            .thenReturn(Optional.of(mapping), Optional.of(mapping.copy(userId = "another-owner")))
        whenever(authenticatedUserContext.requireAuthenticatedUserId()).thenReturn("user-123")

        assertThrows<AccessDeniedException> {
            service().updateOriginalUrl(mapping.urlHash, mapping.originalUrl)
        }
    }

    @Test
    fun `a lost edit is not reported as a successful update`() {
        val mapping = activeMapping()
        whenever(urlRepository.findByUrlHash(mapping.urlHash)).thenReturn(Optional.of(mapping))
        whenever(authenticatedUserContext.requireAuthenticatedUserId()).thenReturn("user-123")

        val error = assertThrows<com.zufar.urlshortener.shared.exception.ApplicationException> {
            service().updateOriginalUrl(mapping.urlHash, "https://new-url.com")
        }
        assertEquals("URL_CHANGED", error.code)
    }

    @Test
    fun `updateOriginalUrl rejects non-owner`() {
        val mapping = activeMapping()
        whenever(urlRepository.findByUrlHash("abc12345")).thenReturn(Optional.of(mapping))
        whenever(authenticatedUserContext.requireAuthenticatedUserId()).thenReturn("other-user")

        assertThrows<AccessDeniedException> {
            service().updateOriginalUrl("abc12345", "https://new-url.com")
        }
    }

    @Test
    fun `updateOriginalUrl validates new URL`() {
        whenever(urlValidator.validateUrl("https://evil.com")).thenThrow(IllegalArgumentException("blocked"))

        assertThrows<IllegalArgumentException> {
            service().updateOriginalUrl("abc12345", "https://evil.com")
        }
    }

    private fun activeMapping() = UrlMapping(
        urlHash = "abc12345",
        shortUrl = "https://localhost:8080/abc12345",
        originalUrl = "https://example.com",
        clickCount = 0,
        createdAt = Instant.parse("2023-12-31T10:15:30Z"),
        expirationDate = Instant.parse("2024-06-01T10:15:30Z"),
        requestIp = "127.0.0.1",
        userAgent = "JUnit",
        userId = "user-123"
    )
}
