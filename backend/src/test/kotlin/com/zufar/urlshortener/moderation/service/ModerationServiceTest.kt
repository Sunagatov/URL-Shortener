package com.zufar.urlshortener.moderation.service

import com.zufar.urlshortener.auth.service.user.AuthenticatedUserContextService
import com.zufar.urlshortener.moderation.config.ModerationProperties
import com.zufar.urlshortener.moderation.dto.AbuseReportRequest
import com.zufar.urlshortener.moderation.dto.DisableUrlMappingRequest
import com.zufar.urlshortener.moderation.entity.AbuseReport
import com.zufar.urlshortener.moderation.repository.AbuseReportRepository
import com.zufar.urlshortener.shared.exception.ApplicationException
import com.zufar.urlshortener.shared.http.ClientIpResolver
import com.zufar.urlshortener.shared.security.AuditLogService
import com.zufar.urlshortener.urls.entity.UrlMapping
import com.zufar.urlshortener.urls.repository.UrlRepository
import com.zufar.urlshortener.urls.service.UrlMappingAccessService
import jakarta.servlet.http.HttpServletRequest
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.junit.jupiter.api.extension.ExtendWith
import org.mockito.Mock
import org.mockito.junit.jupiter.MockitoExtension
import org.mockito.kotlin.any
import org.mockito.kotlin.argumentCaptor
import org.mockito.kotlin.never
import org.mockito.kotlin.mock
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset
import java.util.Optional
import kotlin.test.assertEquals

@ExtendWith(MockitoExtension::class)
class ModerationServiceTest {
    @Mock private lateinit var abuseReportRepository: AbuseReportRepository
    @Mock private lateinit var urlRepository: UrlRepository
    @Mock private lateinit var authenticatedUserContext: AuthenticatedUserContextService
    @Mock private lateinit var clientIpResolver: ClientIpResolver
    @Mock private lateinit var httpRequest: HttpServletRequest
    private val clock: Clock = Clock.fixed(Instant.parse("2024-01-01T10:15:30Z"), ZoneOffset.UTC)

    private fun service(adminUserIds: String = "admin-user", audit: AuditLogService = AuditLogService()) = ModerationService(
        abuseReportRepository = abuseReportRepository,
        urlRepository = urlRepository,
        urlMappingAccessService = UrlMappingAccessService(urlRepository, authenticatedUserContext, clock),
        authenticatedUserIdProvider = authenticatedUserContext,
        clientIpResolver = clientIpResolver,
        moderationProperties = ModerationProperties(adminUserIds),
        auditLogService = audit,
        clock = clock
    )

    @Test
    fun `same reporter gets a fresh vote when the same owner reuses an alias`() {
        val first = mapping()
        val next = first.copy(createdAt = first.createdAt.plusSeconds(60))
        whenever(urlRepository.findByUrlHash(first.urlHash)).thenReturn(Optional.of(first), Optional.of(next))
        whenever(clientIpResolver.resolve(httpRequest)).thenReturn("203.0.113.5")
        whenever(abuseReportRepository.insert(any<AbuseReport>())).thenAnswer { it.arguments[0] }
        val service = service()
        val request = AbuseReportRequest(first.urlHash, null)
        val oldVote = service.reportAbuse(request, httpRequest)
        val newVote = service.reportAbuse(request, httpRequest)
        kotlin.test.assertNotEquals(oldVote.reportId, newVote.reportId)
    }

    @Test
    fun `a replaced mapping cannot be returned as a successful moderator disable`() {
        whenever(authenticatedUserContext.requireAuthenticatedUserId()).thenReturn("admin-user")
        whenever(urlRepository.findByUrlHash("abc12345")).thenReturn(
            Optional.of(mapping()), Optional.of(mapping().copy(createdAt = Instant.now(clock)))
        )
        val ex = assertThrows<ApplicationException> {
            service().disableUrlMapping("abc12345", DisableUrlMappingRequest("phishing"))
        }
        assertEquals("URL_NOT_FOUND", ex.code)
    }

    @Test
    fun `a legacy vote for this mapping counts once and retry repairs its missing warning`() {
        val current = mapping().copy(createdAt = Instant.now(clock).minusSeconds(5))
        whenever(urlRepository.findByUrlHash(current.urlHash)).thenReturn(Optional.of(current))
        whenever(clientIpResolver.resolve(httpRequest)).thenReturn("203.0.113.5")
        whenever(abuseReportRepository.existsByIdAndCreatedAtGreaterThanEqual(any(), any())).thenReturn(true)
        whenever(abuseReportRepository.countByUrlHashAndCreatedAtGreaterThanEqual(current.urlHash, current.createdAt))
            .thenReturn(1)
        service().reportAbuse(AbuseReportRequest(current.urlHash, null), httpRequest)
        verify(abuseReportRepository, never()).insert(any<AbuseReport>())
        verify(urlRepository).requireSafetyInterstitial(current)
    }

    @Test
    fun `reportAbuse stores report with hashed reporter metadata`() {
        whenever(urlRepository.findByUrlHash("abc12345")).thenReturn(Optional.of(mapping()))
        whenever(clientIpResolver.resolve(httpRequest)).thenReturn("127.0.0.1")
        whenever(httpRequest.getHeader("User-Agent")).thenReturn("JUnit")
        whenever(abuseReportRepository.insert(any<AbuseReport>())).thenAnswer {
            (it.arguments[0] as AbuseReport).copy(id = "report-1")
        }

        val audit = mock<AuditLogService>()
        val response = service(audit = audit).reportAbuse(
            AbuseReportRequest("https://zuf.uk/abc12345", "phishing"),
            httpRequest
        )

        val captor = argumentCaptor<AbuseReport>()
        verify(abuseReportRepository).insert(captor.capture())
        verify(audit).record("abuse_report_created", "success", targetId = "abc12345")
        assertEquals("phishing", captor.firstValue.reason)
        assertEquals("report-1", response.reportId)
        assertEquals("abc12345", response.urlHash)
        assertEquals(64, captor.firstValue.reporterIpHash?.length)
        assertEquals(64, captor.firstValue.reporterUserAgentHash?.length)
    }

    @Test
    fun `reportAbuse requires safety interstitial after report threshold`() {
        whenever(urlRepository.findByUrlHash("abc12345")).thenReturn(Optional.of(mapping()))
        whenever(clientIpResolver.resolve(httpRequest)).thenReturn("127.0.0.1")
        whenever(abuseReportRepository.insert(any<AbuseReport>())).thenAnswer {
            (it.arguments[0] as AbuseReport).copy(id = "report-1")
        }
        whenever(abuseReportRepository.countByUrlHashAndCreatedAtGreaterThanEqual(any(), any())).thenReturn(1)

        service().reportAbuse(AbuseReportRequest("abc12345", "phishing"), httpRequest)

        verify(urlRepository).requireSafetyInterstitial(mapping())
        verify(urlRepository, never()).save(any<UrlMapping>())
    }

    @Test
    fun `reportAbuse never permanently disables mapping after report threshold`() {
        whenever(urlRepository.findByUrlHash("abc12345")).thenReturn(Optional.of(mapping()))
        whenever(clientIpResolver.resolve(httpRequest)).thenReturn("127.0.0.1")
        whenever(abuseReportRepository.insert(any<AbuseReport>())).thenAnswer {
            (it.arguments[0] as AbuseReport).copy(id = "report-1")
        }
        whenever(abuseReportRepository.countByUrlHashAndCreatedAtGreaterThanEqual(any(), any())).thenReturn(3)

        service().reportAbuse(AbuseReportRequest("abc12345", "phishing"), httpRequest)

        verify(urlRepository, never()).save(any<UrlMapping>())
        verify(urlRepository).requireSafetyInterstitial(mapping())
    }

    @Test
    fun `duplicate report is acknowledged without adding another vote`() {
        whenever(urlRepository.findByUrlHash("abc12345")).thenReturn(Optional.of(mapping()))
        whenever(clientIpResolver.resolve(httpRequest)).thenReturn("203.0.113.5")
        whenever(abuseReportRepository.insert(any<AbuseReport>()))
            .thenThrow(org.springframework.dao.DuplicateKeyException("duplicate reporter"))

        val response = service().reportAbuse(AbuseReportRequest("abc12345", "phishing"), httpRequest)

        assertEquals("abc12345", response.urlHash)
        verify(abuseReportRepository).countByUrlHashAndCreatedAtGreaterThanEqual("abc12345", mapping().createdAt)
        verify(urlRepository, never()).requireSafetyInterstitial(any())
    }

    @Test
    fun `report protection is recorded even when destination already has a warning`() {
        whenever(urlRepository.findByUrlHash("abc12345")).thenReturn(Optional.of(mapping().copy(
            safetyInterstitialRequired = true, safetyInterstitialReason = "http_destination")))
        whenever(clientIpResolver.resolve(httpRequest)).thenReturn("203.0.113.5")
        whenever(abuseReportRepository.insert(any<AbuseReport>())).thenAnswer { it.arguments[0] }
        whenever(abuseReportRepository.countByUrlHashAndCreatedAtGreaterThanEqual(any(), any())).thenReturn(1)
        service().reportAbuse(AbuseReportRequest("abc12345", "phishing"), httpRequest)
        verify(urlRepository).requireSafetyInterstitial(mapping().copy(
            safetyInterstitialRequired = true, safetyInterstitialReason = "http_destination"))
    }

    @Test
    fun `disableUrlMapping rejects non-admin user`() {
        whenever(authenticatedUserContext.requireAuthenticatedUserId()).thenReturn("normal-user")

        val ex = assertThrows<ApplicationException> {
            service().disableUrlMapping("abc12345", DisableUrlMappingRequest("phishing"))
        }

        assertEquals("MODERATION_FORBIDDEN", ex.code)
    }

    @Test
    fun `disableUrlMapping rejects malformed url hash before loading mapping`() {
        whenever(authenticatedUserContext.requireAuthenticatedUserId()).thenReturn("admin-user")

        val ex = assertThrows<ApplicationException> {
            service().disableUrlMapping("../abc12345", DisableUrlMappingRequest("phishing"))
        }

        assertEquals("INVALID_ABUSE_REPORT", ex.code)
        verify(urlRepository, never()).findByUrlHash(any())
    }

    @Test
    fun `disableUrlMapping marks mapping disabled for configured admin`() {
        whenever(authenticatedUserContext.requireAuthenticatedUserId()).thenReturn("admin-user")
        val disabledAt = Instant.parse("2024-01-01T10:15:30Z")
        whenever(urlRepository.findByUrlHash("abc12345")).thenReturn(
            Optional.of(mapping()), Optional.of(mapping().copy(disabled = true, disabledReason = "phishing", disabledAt = disabledAt))
        )

        val result = service().disableUrlMapping("abc12345", DisableUrlMappingRequest("phishing"))

        verify(urlRepository).disable(mapping(), "phishing", disabledAt)
        verify(urlRepository, never()).save(any<UrlMapping>())
        assertEquals(true, result.disabled)
        assertEquals("phishing", result.disabledReason)
        assertEquals(disabledAt, result.disabledAt)
    }

    @Test
    fun `disable audit identifies the current destination after a concurrent edit`() {
        val audit = mock<AuditLogService>()
        val disabledAt = Instant.now(clock)
        val current = mapping().copy(originalUrl = "https://current.example/path", disabled = true,
            disabledReason = "phishing", disabledAt = disabledAt)
        whenever(authenticatedUserContext.requireAuthenticatedUserId()).thenReturn("admin-user")
        whenever(urlRepository.findByUrlHash("abc12345")).thenReturn(Optional.of(mapping()), Optional.of(current))

        val result = service(audit = audit).disableUrlMapping("abc12345", DisableUrlMappingRequest("phishing"))

        assertEquals(current.originalUrl, result.originalUrl)
        verify(audit).record("short_url_disabled", "success", "admin-user", "abc12345", current.originalUrl)
    }

    private fun mapping() = UrlMapping(
        urlHash = "abc12345",
        shortUrl = "https://zuf.uk/abc12345",
        originalUrl = "https://example.com",
        clickCount = 0,
        createdAt = Instant.parse("2023-12-31T10:15:30Z"),
        expirationDate = Instant.parse("2024-12-31T10:15:30Z"),
        requestIp = null,
        userAgent = null,
        userId = "user-123"
    )
}
