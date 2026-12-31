package com.zufar.urlshortener.urls.controller

import com.zufar.urlshortener.shared.exception.ApplicationException
import com.zufar.urlshortener.shared.http.ClientIpResolver
import com.zufar.urlshortener.shared.web.GlobalExceptionHandler
import com.zufar.urlshortener.urls.entity.UrlMapping
import com.zufar.urlshortener.urls.service.UrlManagementService
import com.zufar.urlshortener.urls.service.UrlVisitEventType
import com.zufar.urlshortener.urls.service.UrlVisitSourceType
import com.zufar.urlshortener.urls.service.UrlVisitTracker
import com.zufar.urlshortener.urls.service.UrlVisitTrackingCommand
import jakarta.servlet.http.HttpServletRequest
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.mockito.Mock
import org.mockito.junit.jupiter.MockitoExtension
import org.mockito.kotlin.argumentCaptor
import org.mockito.kotlin.never
import org.mockito.kotlin.verify
import org.mockito.kotlin.whenever
import org.springframework.http.MediaType
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.content
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status
import org.springframework.test.web.servlet.setup.MockMvcBuilders
import java.time.Clock
import java.time.Instant
import java.time.ZoneOffset
import kotlin.test.assertEquals
import kotlin.test.assertTrue

@ExtendWith(MockitoExtension::class)
class UrlRedirectEdgeCasesTest {

    @Mock private lateinit var urlManagementService: UrlManagementService
    @Mock private lateinit var urlVisitTracker: UrlVisitTracker
    @Mock private lateinit var clientIpResolver: ClientIpResolver
    @Mock private lateinit var httpRequest: HttpServletRequest
    private val clock: Clock = Clock.fixed(Instant.parse("2024-01-01T10:15:30Z"), ZoneOffset.UTC)

    private fun controller(maxCacheSeconds: Long = 3600) = UrlRedirectController(
        urlManagementService = urlManagementService,
        urlVisitTracker = urlVisitTracker,
        clientIpResolver = clientIpResolver,
        maxRedirectCacheSeconds = maxCacheSeconds,
        clock = clock
    )

    @Test
    fun `missing redirect preserves 404 for image requests and the JSON contract for browsers`() {
        whenever(urlManagementService.getActiveUrlMapping("missing"))
            .thenThrow(ApplicationException.notFound("URL_NOT_FOUND", "URL mapping not found"))
        val mvc = MockMvcBuilders.standaloneSetup(controller())
            .setControllerAdvice(GlobalExceptionHandler())
            .build()

        mvc.perform(get("/missing").accept(MediaType.IMAGE_PNG))
            .andExpect(status().isNotFound)
            .andExpect(content().string(""))
        mvc.perform(get("/missing").header("Accept", "application/json;q=0, image/png"))
            .andExpect(status().isNotFound)
            .andExpect(content().string(""))
        mvc.perform(get("/missing").accept(MediaType.TEXT_HTML, MediaType.ALL))
            .andExpect(status().isNotFound)
            .andExpect(jsonPath("$.code").value("URL_NOT_FOUND"))
    }

    @Test
    fun `redirect tracks QR scan when qr parameter is present`() {
        val mapping = activeMapping()
        whenever(urlManagementService.getActiveUrlMapping("abc12345")).thenReturn(mapping)
        whenever(clientIpResolver.resolve(httpRequest)).thenReturn("10.0.0.1")

        controller().redirect("abc12345", "true", null, httpRequest)

        val captor = argumentCaptor<UrlVisitTrackingCommand>()
        verify(urlVisitTracker).track(captor.capture())
        assertEquals(UrlVisitSourceType.QR, captor.firstValue.sourceType)
        assertEquals(UrlVisitEventType.QR_SCAN, captor.firstValue.eventType)
    }

    @Test
    fun `redirect tracks link click when qr parameter is absent`() {
        val mapping = activeMapping()
        whenever(urlManagementService.getActiveUrlMapping("abc12345")).thenReturn(mapping)
        whenever(clientIpResolver.resolve(httpRequest)).thenReturn("10.0.0.1")

        controller().redirect("abc12345", null, null, httpRequest)

        val captor = argumentCaptor<UrlVisitTrackingCommand>()
        verify(urlVisitTracker).track(captor.capture())
        assertEquals(UrlVisitSourceType.REDIRECT, captor.firstValue.sourceType)
        assertEquals(UrlVisitEventType.LINK_CLICK, captor.firstValue.eventType)
    }

    @Test
    fun `redirect returns 302 with Location header`() {
        val mapping = activeMapping()
        whenever(urlManagementService.getActiveUrlMapping("abc12345")).thenReturn(mapping)
        whenever(clientIpResolver.resolve(httpRequest)).thenReturn("10.0.0.1")

        val response = controller().redirect("abc12345", null, null, httpRequest)

        assertEquals(302, response.statusCode.value())
        assertEquals("https://example.com", response.headers.location.toString())
    }

    @Test
    fun `redirect includes Referrer-Policy header`() {
        val mapping = activeMapping()
        whenever(urlManagementService.getActiveUrlMapping("abc12345")).thenReturn(mapping)
        whenever(clientIpResolver.resolve(httpRequest)).thenReturn("10.0.0.1")

        val response = controller().redirect("abc12345", null, null, httpRequest)

        assertEquals("no-referrer", response.headers.getFirst("Referrer-Policy"))
    }

    @Test
    fun `redirect includes Cache-Control with public directive`() {
        val mapping = activeMapping()
        whenever(urlManagementService.getActiveUrlMapping("abc12345")).thenReturn(mapping)
        whenever(clientIpResolver.resolve(httpRequest)).thenReturn("10.0.0.1")

        val response = controller().redirect("abc12345", null, null, httpRequest)

        val cacheControl = response.headers.cacheControl
        assertTrue(cacheControl!!.contains("public"))
    }

    @Test
    fun `redirect caps Cache-Control at maxRedirectCacheSeconds`() {
        // Mapping expires far in the future, but max cache is 60 seconds
        val mapping = activeMapping(expirationDate = Instant.parse("2025-01-01T10:15:30Z"))
        whenever(urlManagementService.getActiveUrlMapping("abc12345")).thenReturn(mapping)
        whenever(clientIpResolver.resolve(httpRequest)).thenReturn("10.0.0.1")

        val response = controller(maxCacheSeconds = 60).redirect("abc12345", null, null, httpRequest)

        val cacheControl = response.headers.cacheControl!!
        assertTrue(cacheControl.contains("max-age=60"))
    }

    @Test
    fun `redirect returns no-store for URL expiring in the past`() {
        // Mapping that just expired (edge case: getActiveUrlMapping still returned it)
        val mapping = activeMapping(expirationDate = Instant.parse("2024-01-01T10:15:29Z"))
        whenever(urlManagementService.getActiveUrlMapping("abc12345")).thenReturn(mapping)
        whenever(clientIpResolver.resolve(httpRequest)).thenReturn("10.0.0.1")

        val response = controller().redirect("abc12345", null, null, httpRequest)

        val cacheControl = response.headers.cacheControl!!
        assertTrue(cacheControl.contains("no-store"))
    }

    @Test
    fun `redirect passes correct urlHash and userId in analytics command`() {
        val mapping = activeMapping()
        whenever(urlManagementService.getActiveUrlMapping("abc12345")).thenReturn(mapping)
        whenever(clientIpResolver.resolve(httpRequest)).thenReturn("10.0.0.1")
        whenever(httpRequest.getHeader("Referer")).thenReturn("https://twitter.com")
        whenever(httpRequest.getHeader("User-Agent")).thenReturn("Mozilla/5.0")

        controller().redirect("abc12345", null, null, httpRequest)

        val captor = argumentCaptor<UrlVisitTrackingCommand>()
        verify(urlVisitTracker).track(captor.capture())
        assertEquals("abc12345", captor.firstValue.urlHash)
        assertEquals("user-123", captor.firstValue.userId)
        assertEquals("https://twitter.com", captor.firstValue.referer)
        assertEquals("Mozilla/5.0", captor.firstValue.userAgent)
    }

    @Test
    fun `redirect shows safety interstitial before suspicious link redirect`() {
        val mapping = activeMapping(safetyInterstitialRequired = true)
        whenever(urlManagementService.getActiveUrlMapping("abc12345")).thenReturn(mapping)

        val response = controller().redirect("abc12345", null, null, httpRequest)

        assertEquals(200, response.statusCode.value())
        assertTrue((response.body as String).contains("Continue to external site"))
        assertTrue((response.body as String).contains("/abc12345?continue=1"))
        verify(urlVisitTracker, never()).track(org.mockito.kotlin.any())
    }

    @Test
    fun `redirect continues through safety interstitial when continue flag is present`() {
        val mapping = activeMapping(safetyInterstitialRequired = true)
        whenever(urlManagementService.getActiveUrlMapping("abc12345")).thenReturn(mapping)
        whenever(clientIpResolver.resolve(httpRequest)).thenReturn("10.0.0.1")

        val response = controller().redirect("abc12345", null, "1", httpRequest)

        assertEquals(302, response.statusCode.value())
        assertEquals("https://example.com", response.headers.location.toString())
        verify(urlVisitTracker).track(org.mockito.kotlin.any())
    }

    private fun activeMapping(
        expirationDate: Instant = Instant.parse("2024-06-01T10:15:30Z"),
        safetyInterstitialRequired: Boolean = false
    ) = UrlMapping(
        urlHash = "abc12345",
        shortUrl = "https://localhost:8080/abc12345",
        originalUrl = "https://example.com",
        clickCount = 0,
        createdAt = Instant.parse("2023-12-31T10:15:30Z"),
        expirationDate = expirationDate,
        requestIp = "127.0.0.1",
        userAgent = "JUnit",
        userId = "user-123",
        safetyInterstitialRequired = safetyInterstitialRequired,
        safetyInterstitialReason = if (safetyInterstitialRequired) "anonymous_creator" else null
    )
}
