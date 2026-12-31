package com.zufar.urlshortener.shared.web
import com.zufar.urlshortener.shared.exception.ApplicationException
import org.springframework.http.HttpHeaders
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.http.ResponseEntity
import org.springframework.http.converter.HttpMessageNotReadableException
import org.springframework.security.access.AccessDeniedException
import org.springframework.security.authentication.BadCredentialsException
import org.springframework.security.core.AuthenticationException
import org.springframework.validation.FieldError
import org.springframework.web.ErrorResponse as MvcErrorResponse
import org.springframework.web.HttpMediaTypeNotAcceptableException
import org.springframework.web.accept.HeaderContentNegotiationStrategy
import org.springframework.web.bind.MethodArgumentNotValidException
import org.springframework.web.bind.annotation.ControllerAdvice
import org.springframework.web.bind.annotation.ExceptionHandler
import org.springframework.web.context.request.RequestContextHolder
import org.springframework.web.context.request.ServletRequestAttributes
import org.springframework.web.context.request.ServletWebRequest
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException
import org.springframework.web.servlet.resource.NoResourceFoundException

private const val INVALID_INPUT_CODE = "INVALID_INPUT"
private const val INVALID_CREDENTIALS_CODE = "INVALID_CREDENTIALS"
private const val AUTHENTICATION_FAILED_CODE = "AUTHENTICATION_FAILED"
private const val ACCESS_DENIED_CODE = "ACCESS_DENIED"
private const val REQUEST_VALIDATION_FAILED_CODE = "REQUEST_VALIDATION_FAILED"
private const val MALFORMED_JSON_CODE = "MALFORMED_JSON"
private const val RESOURCE_NOT_FOUND_CODE = "RESOURCE_NOT_FOUND"
private const val INTERNAL_SERVER_ERROR_CODE = "INTERNAL_SERVER_ERROR"

@Suppress("unused")
@ControllerAdvice
class GlobalExceptionHandler {

    @ExceptionHandler(IllegalArgumentException::class)
    fun handleIllegalArgumentException(ex: IllegalArgumentException): ResponseEntity<ErrorResponse> {
        return errorResponse(HttpStatus.BAD_REQUEST, ex.message ?: "Invalid input", INVALID_INPUT_CODE)
    }

    @ExceptionHandler(BadCredentialsException::class)
    fun handleBadCredentialsException(ex: BadCredentialsException): ResponseEntity<ErrorResponse> {
        return errorResponse(HttpStatus.UNAUTHORIZED, "Invalid email or password", INVALID_CREDENTIALS_CODE)
    }

    @ExceptionHandler(AuthenticationException::class)
    fun handleAuthenticationException(ex: AuthenticationException): ResponseEntity<ErrorResponse> {
        return errorResponse(HttpStatus.UNAUTHORIZED, "Authentication failed", AUTHENTICATION_FAILED_CODE)
    }

    @ExceptionHandler(AccessDeniedException::class)
    fun handleAccessDeniedException(ex: AccessDeniedException): ResponseEntity<ErrorResponse> {
        return errorResponse(HttpStatus.FORBIDDEN, ex.message ?: "Access denied", ACCESS_DENIED_CODE)
    }

    @ExceptionHandler(ApplicationException::class)
    fun handleApplicationException(ex: ApplicationException): ResponseEntity<ErrorResponse> {
        return errorResponse(ex.status, ex.message, ex.code, ex.retryAfterSeconds)
    }

    @ExceptionHandler(MethodArgumentNotValidException::class)
    fun handleMethodArgumentNotValidException(ex: MethodArgumentNotValidException): ResponseEntity<ErrorResponse> {
        val message = ex.bindingResult.allErrors.firstOrNull()?.let { error ->
            when (error) {
                is FieldError -> error.defaultMessage ?: "${error.field} is invalid"
                else -> error.defaultMessage ?: "Request validation failed"
            }
        } ?: "Request validation failed"

        return errorResponse(HttpStatus.BAD_REQUEST, message, REQUEST_VALIDATION_FAILED_CODE)
    }

    @ExceptionHandler(HttpMessageNotReadableException::class)
    fun handleHttpMessageNotReadableException(ex: HttpMessageNotReadableException): ResponseEntity<ErrorResponse> {
        val cause = ex.mostSpecificCause
        val exceptionClassName = cause::class.java.name
        val message = when {
            cause.isMissingRequiredField() -> "Required request field is missing"
            exceptionClassName.endsWith(".InvalidFormatException") -> "Request field has an invalid value or type"
            exceptionClassName.endsWith(".MismatchedInputException") ||
                exceptionClassName.endsWith(".MissingKotlinParameterException") ->
                "Request field has an invalid value or type"

            else -> "Malformed JSON request"
        }

        return errorResponse(HttpStatus.BAD_REQUEST, message, MALFORMED_JSON_CODE)
    }

    @ExceptionHandler(NoResourceFoundException::class)
    fun handleNoResourceFoundException(): ResponseEntity<ErrorResponse> =
        errorResponse(HttpStatus.NOT_FOUND, "Resource not found", RESOURCE_NOT_FOUND_CODE)

    @ExceptionHandler(MethodArgumentTypeMismatchException::class)
    fun handleParameterTypeMismatch(): ResponseEntity<ErrorResponse> =
        errorResponse(HttpStatus.BAD_REQUEST, "Invalid request parameter", INVALID_INPUT_CODE)

    @ExceptionHandler(Exception::class)
    fun handleException(ex: Exception): ResponseEntity<ErrorResponse> {
        // Preserve Spring's protocol headers (Allow, Accept) without echoing input.
        val mvcError = ex as? MvcErrorResponse
        val status = mvcError?.statusCode
        if (mvcError != null && status is HttpStatus && status.is4xxClientError) {
            val response = ResponseEntity.status(status).headers(mvcError.headers)
            if (status == HttpStatus.NOT_ACCEPTABLE || !acceptsJson()) return response.build()
            val request = currentRequestAttributes()?.request
            return response.body(ErrorResponse.of(request, status, status.reasonPhrase))
        }

        logger.error(
            "request_failed method={} path={} status={} errorCode={}",
            currentMethod(),
            currentPath(),
            HttpStatus.INTERNAL_SERVER_ERROR.value(),
            INTERNAL_SERVER_ERROR_CODE,
            ex
        )
        return errorResponse(
            HttpStatus.INTERNAL_SERVER_ERROR,
            "An unexpected error occurred",
            INTERNAL_SERVER_ERROR_CODE
        )
    }

    private fun currentMethod(): String =
        currentRequestAttributes()?.request?.method ?: HttpMethod.GET.name()

    private fun currentPath(): String =
        currentRequestAttributes()?.request?.requestURI ?: "-"

    private fun currentRequestAttributes(): ServletRequestAttributes? =
        RequestContextHolder.getRequestAttributes() as? ServletRequestAttributes

    private fun Throwable.isMissingRequiredField(): Boolean {
        val detail = message ?: return false
        return detail.contains("missing", ignoreCase = true) ||
            detail.contains("creator parameter", ignoreCase = true) ||
            detail.contains("non-null", ignoreCase = true) ||
            detail.contains("must not be null", ignoreCase = true) ||
            detail.contains("null value", ignoreCase = true) ||
            detail.contains("required creator property", ignoreCase = true)
    }

    // A second negotiation failure in an exception handler can turn a missing link into a 500.
    private fun acceptsJson(): Boolean {
        val request = currentRequestAttributes()?.request ?: return true
        return try {
            acceptHeader.resolveMediaTypes(ServletWebRequest(request)).any { type ->
                type.qualityValue > 0 && (type.isCompatibleWith(MediaType.APPLICATION_JSON) ||
                    type.isCompatibleWith(jsonSuffix))
            }
        } catch (_: HttpMediaTypeNotAcceptableException) {
            false
        }
    }

    private fun errorResponse(
        status: HttpStatus,
        message: String,
        code: String,
        retryAfterSeconds: Long? = null
    ): ResponseEntity<ErrorResponse> {
        val response = ResponseEntity.status(status)
            .headers { headers ->
                if (retryAfterSeconds != null) headers.set(HttpHeaders.RETRY_AFTER, retryAfterSeconds.toString())
            }
        if (!acceptsJson()) return response.build()
        return response.body(ErrorResponse.of(currentRequestAttributes()?.request, status, message, code, retryAfterSeconds))
    }
}

private val acceptHeader = HeaderContentNegotiationStrategy()
private val jsonSuffix = MediaType("application", "*+json")
private val logger = org.slf4j.LoggerFactory.getLogger(GlobalExceptionHandler::class.java)
