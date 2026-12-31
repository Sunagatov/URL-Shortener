# Feature: URL Redirect

## Overview
Redirects users from a shortened URL to the original destination URL.

## User Story
**As a** user  
**I want to** click on a shortened URL  
**So that** I am redirected to the original website

## API Endpoint
```
GET /{urlHash}
```

## Request

### Headers
```
None required (public endpoint)
```

### Path Parameters
- **urlHash**: The unique identifier of the shortened URL (e.g., `abc123`)

## Response

### Success (302 Found)
```
HTTP/1.1 302 Found
Location: https://www.example.com/original-page
Cache-Control: max-age=3600, public, no-transform
Referrer-Policy: no-referrer
```

### Lookup and response rules

1. Resolve the alias against MongoDB. Missing, expired and disabled links return 404.
   Errors keep their status and headers even when the caller accepts only
   non-JSON content, such as an image request. In that case the body is empty.
2. Validate the destination again. A temporary DNS lookup failure returns 503
   with a retry delay. A prohibited destination returns 404. Disabling it requires
   that the same mapping still points to the inspected URL.
3. When a warning is required, return a 200 confirmation page with no-store
   caching. The continuation uses `continue=1` and preserves the QR flag.
4. An accepted GET queues a visit. The presence of `qr` marks a QR scan.
   HEAD does not record a visit. Tracking is bounded and asynchronous, so
   successful redirects can outnumber stored events.
5. Send 302 with the validated Location and no-referrer policy. Cache lifetime
   is bounded by remaining link lifetime and `APP_URLS_REDIRECT_MAX_CACHE_SECONDS`.
   An already cached redirect can outlive a destination edit or a warning.

## Operations and verification

The public route uses the `public_redirect` rate policy and
[trusted proxy rules](abuse-safeguards.md). No frontend JavaScript is required.
The access service calls its lookup method internally, so Spring's proxy-based
cache advice does not intercept this path. Measure actual lookup and redirect
latency before drawing conclusions about the 100 ms performance target.

Use a disposable link in the local stack. Inspect the status and Location with
`curl -I http://localhost:8080/abc123` after creating that alias. Avoid following
the redirect. Check a GET separately for visit recording, including QR scans.
Check missing, expired and disabled links, and the warning page before and
after confirmation. Browser compatibility beyond the tested browsers remains
a separate verification step.

See [link creation](url-shorten.md), [moderation](abuse-safeguards.md) and
[analytics](../../README.md#analytics-when-an-alias-is-reused).
