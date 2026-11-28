package com.zufar.urlshortener.shared.security

import com.zufar.urlshortener.shared.UNAUTHORIZED_ACCESS_MESSAGE
import com.zufar.urlshortener.shared.http.ErrorResponseWriter
import com.zufar.urlshortener.shared.web.ApplicationRoutes
import io.micrometer.core.instrument.MeterRegistry
import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.http.HttpStatus
import org.springframework.security.core.AuthenticationException
import org.springframework.security.web.AuthenticationEntryPoint
import org.springframework.stereotype.Component

@Component
class RestAuthenticationEntryPoint(
    private val errorResponseWriter: ErrorResponseWriter,
    private val meterRegistry: MeterRegistry
) : AuthenticationEntryPoint {

    override fun commence(
        request: HttpServletRequest,
        response: HttpServletResponse,
        authException: AuthenticationException
    ) {
        val route = ApplicationRoutes.resolveRateLimitedRoute(request)?.name?.lowercase() ?: "other"
        meterRegistry.counter("http.auth.denied", "route", route).increment()
        errorResponseWriter.write(request, response, HttpStatus.UNAUTHORIZED, UNAUTHORIZED_ACCESS_MESSAGE)
    }
}
