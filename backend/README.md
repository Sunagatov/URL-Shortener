<div style="text-align: center;">
  <br>
  <h1>🔗 URL Shortener Backend</h1>
  <p><strong>A Kotlin + Spring Boot backend for URL shortening — fast, secure, and scalable.</strong></p>
  <p>
    <a href="https://t.me/zufarexplained">💬 Community</a> ·
    <a href="https://zuf.uk/">🚀 Live Demo</a> ·
    <a href="#-contributing">🤝 Contributing</a> ·
    <a href="https://github.com/Sunagatov/URL-Shortener/issues">🐛 Issues</a>
  </p>

  [![License: CC BY-NC 4.0](https://img.shields.io/badge/license-CC%20BY--NC%204.0-lightgrey.svg)](https://creativecommons.org/licenses/by-nc/4.0/)
  [![GitHub Stars](https://img.shields.io/github/stars/Sunagatov/URL-Shortener)](https://github.com/Sunagatov/URL-Shortener/stargazers)
  [![GitHub Forks](https://img.shields.io/github/forks/Sunagatov/URL-Shortener?style=social)](https://github.com/Sunagatov/URL-Shortener/network/members)
  [![Contributors](https://img.shields.io/github/contributors/Sunagatov/URL-Shortener)](https://github.com/Sunagatov/URL-Shortener/graphs/contributors)
  [![Docker Pulls](https://img.shields.io/docker/pulls/zufarexplainedit/url-shortener.svg)](https://hub.docker.com/r/zufarexplainedit/url-shortener/)
</div>

---

## 🚀 Quick Start

Geographic analytics accepts an optional MMDB city database through `GEOIP_DB_PATH`.
Without it, visits retain null country/city values and location breakdowns show
Unknown. A missing/corrupt database never prevents shortening or redirecting.
The `analytics.geoip.database.available` and
`analytics.geoip.database.build.epoch.seconds` gauges expose loaded capability
and the database's real build timestamp. The reader closes during shutdown.

The Docker build accepts `GEOIP_DB_URL` and `GEOIP_DB_SHA256` for a checksum-pinned
DB-IP City Lite snapshot; a failed download or digest check fails the build.
DB-IP Lite has reduced accuracy and coverage. Pages displaying location
results include attribution under CC BY 4.0. Previously missing locations are not reconstructed.

**📋 Prerequisites:** Java 25, the checked-in Gradle wrapper, MongoDB 7+, Docker Desktop

```bash
# 1. 📥 Clone
git clone https://github.com/Sunagatov/URL-Shortener.git && cd URL-Shortener

# 2. 📂 Enter the backend module
cd backend

# 3. 🔧 Fill in your local credentials
cp .env.example .env.local
# Set JWT_SECRET and point MONGODB_URI at your local MongoDB instance.
```

> ⚠️ **Never commit real credentials.** `.env.example` is a tracked sample. `.env.local` is ignored and auto-imported for local startup.

---

### Option A — IntelliJ + infra in Docker *(recommended for development)*

```bash
# Start only MongoDB
docker compose up -d mongo
```

This [Compose file](docker-compose.yml) publishes MongoDB on `127.0.0.1:27018` by default.
Set `MONGODB_URI=mongodb://127.0.0.1:27018` in `.env.local` unless you changed
`MONGODB_HOST_PORT`. Start the app from IntelliJ or the terminal.

```bash
./gradlew bootRun
```

Spring Boot auto-imports `.env.local` for local startup, so exporting those variables manually is not required.

---

### Option B — Everything in Docker

Docker also reads `.env.local` for local secrets and app config. Edit `.env.local` for local values; Compose overrides only the Mongo host inside the app container so it connects to `mongo` instead of `localhost`.

```bash
docker compose up -d --build
```

For the frontend, backend and database together, follow the
[root Compose instructions](../README.md#start-the-local-stack). Stop the
backend-only stack first so that the two API containers do not compete for port 8080.

---

**🧪 Run the tests**

Run the following command from `backend/`. The integration tests gated by
`URL_SHORTENER_TEST_MONGO_URI` also need a disposable MongoDB instance.
See the [CI workflow](../.github/workflows/dev-branch-pr-deployment-pipeline.yml)
for the isolated test setup. Gradle tracks the optional loopback MongoDB
endpoint as a test input so enabling it invalidates a cached run that skipped
the database cases.

```bash
./gradlew test
```

---

## Authentication security

See [Authentication security lifecycle](docs/features/auth-security-lifecycle.md)
for password-hash compatibility, one-use emailed recovery, session revocation,
Google linking/PKCE, atomic account updates and verification attempt limits.
Use a test mailbox and a local frontend URL when testing password recovery.

## Analytics when an alias is reused

Visit history can outlive a deleted or expired mapping. Per-link reports and CSV
exports use the authorized mapping's hash, owner and creation time. Queued click
and QR updates must still match all three fields at write time. Account reports
retain the owner's historical counts. Top links omit URLs when no current mapping
belongs to the owner or the selected visits span multiple uses of the alias.

The loopback MongoDB suite exercises these boundaries with synthetic events.
Keep the account totals and per-link reports separate when testing alias reuse.

## 🤔 What is this?

URL Shortener Backend is a REST API that generates short URLs from long ones, handles redirects, and manages user authentication with JWT tokens. Built with Kotlin and Spring Boot, it features caching, rate limiting, and MongoDB for storage.

---

## 🛠️ Tech Stack

| 📂 Category | 🔧 Technology |
|---|---|
| 💻 Language | Kotlin 2.4.21 |
| ☕ JVM | Java 25 (LTS) |
| 🏗️ Framework | Spring Boot 4.1.2, Spring Security, Spring Actuator |
| 🗄️ Database | MongoDB 7 |
| 🔐 Auth | JWT (access + refresh tokens) |
| ⚡ Caching | Caffeine (30 minutes after write by default) |
| 🚦 Rate Limiting | Bucket4j with separate policies for authentication, creation, redirects, browser logs and authenticated requests |
| 🧪 Testing | JUnit Jupiter, Spring Boot Test, Mockito |
| 📝 API Docs | OpenAPI 3 (Scalar) |
| 🚢 Deployment | Docker (multi-stage build) |

---

## ✨ Features

| Feature | Description | Spec |
|---|---|---|
| 🔐 **Sign Up** | Email and password registration with optional six-digit email verification | [docs/features/auth-signup.md](docs/features/auth-signup.md) |
| 🔑 **Sign In** | Authentication with credentials, token generation | [docs/features/auth-signin.md](docs/features/auth-signin.md) |
| 🔄 **Token Refresh** | Refresh access tokens without re-authentication | [docs/features/auth-refresh-token.md](docs/features/auth-refresh-token.md) |
| 🔗 **Shorten URL** | Generate short URLs with optional expiration | [docs/features/url-shorten.md](docs/features/url-shorten.md) |
| ↗️ **URL Redirect** | HTTP 302 redirects with analytics, or a confirmation page for links that require a safety check | [docs/features/url-redirect.md](docs/features/url-redirect.md) |

See also [abuse safeguards](docs/features/abuse-safeguards.md),
[expiration reminders](docs/features/url-expiration-reminders.md) and
[profile updates](docs/features/user-profile.md).

---

## 📁 Project Structure

The [Kotlin source](src/main/kotlin/com/zufar/urlshortener) is organised by feature.

| Package | Responsibility |
| --- | --- |
| [auth](src/main/kotlin/com/zufar/urlshortener/auth) | Registration, sign-in, token refresh and account recovery |
| [users](src/main/kotlin/com/zufar/urlshortener/users) | User accounts and profiles |
| [urls](src/main/kotlin/com/zufar/urlshortener/urls) | Link creation, management, redirects and expiration |
| [analytics](src/main/kotlin/com/zufar/urlshortener/analytics) | Link visits and account statistics |
| [moderation](src/main/kotlin/com/zufar/urlshortener/moderation) | Abuse reports and link moderation |
| [frontendlogs](src/main/kotlin/com/zufar/urlshortener/frontendlogs) | Browser log ingestion |
| [health](src/main/kotlin/com/zufar/urlshortener/health) | Service health checks |
| [shared](src/main/kotlin/com/zufar/urlshortener/shared) | Shared web, caching and rate limit configuration |

---

## ⚙️ Environment Variables

| Variable | Required | Description |
|---|---|---|
| `JWT_SECRET` | ✅ | Secret key for JWT signing (min 256 bits) |
| `MONGODB_URI` | ❌ | Defaults to `mongodb://localhost:27018` for a host process. Compose uses its internal MongoDB service. |
| `MONGODB_DATABASE_NAME` | ❌ | Optional. Defaults to `urlshortener`. Legacy `MONGODB_DATABASE` is also supported. |
| `SERVER_BASE_URL` | ❌ | Defaults to `http://localhost:8080` |
| `SERVER_PORT` | ❌ | Defaults to `8080` |
| `APP_AUTH_EMAIL_VERIFICATION_ENABLED` | ❌ | Defaults to `false` |
| `APP_AUTH_EMAIL_VERIFICATION_EXPIRATION_MINUTES` | ❌ | Defaults to `10` |
| `APP_AUTH_EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS` | ❌ | Defaults to `60` |
| `APP_AUTH_EMAIL_VERIFICATION_MAIL_FROM` | ❌ | Defaults to `noreply@shorty.local` |
| `MAIL_HOST` | ❌ | SMTP hostname. Empty by default |
| `MAIL_PORT` | ❌ | Defaults to `587` |
| `MAIL_USERNAME` | ❌ | SMTP username |
| `MAIL_PASSWORD` | ❌ | SMTP password |
| `MAIL_SMTP_AUTH` | ❌ | Defaults to `true` |
| `MAIL_SMTP_STARTTLS_ENABLE` | ❌ | Defaults to `true` |
| `APP_URLS_EXPIRATION_DEFAULT_DAYS` | ❌ | Defaults to `365` |
| `APP_URLS_EXPIRATION_MAX_DAYS` | ❌ | Defaults to `365` |
| `APP_URLS_SHORT_CODE_MAX_GENERATION_ATTEMPTS` | ❌ | Defaults to `10` |
| `APP_URLS_PAGINATION_DEFAULT_PAGE` | ❌ | Defaults to `0` |
| `APP_URLS_PAGINATION_DEFAULT_SIZE` | ❌ | Defaults to `10` |
| `APP_URLS_PAGINATION_MAX_SIZE` | ❌ | Defaults to `100` |
| `APP_URLS_REDIRECT_MAX_CACHE_SECONDS` | ❌ | Defaults to `3600` |
| `APP_URLS_PROTECTION_GLOBAL_DAILY_QUOTA` | ❌ | Defaults to `2000` |
| `APP_URLS_PROTECTION_ANONYMOUS_DAILY_QUOTA` | ❌ | Defaults to `25` |
| `APP_URLS_PROTECTION_AUTHENTICATED_DAILY_QUOTA` | ❌ | Defaults to `250` |
| `APP_URLS_PROTECTION_DESTINATION_HOST_DAILY_QUOTA` | ❌ | Defaults to `500` |
| `APP_URLS_PROTECTION_SAFETY_INTERSTITIAL_FOR_ANONYMOUS` | ❌ | Defaults to `true` |
| `APP_URLS_PROTECTION_SAFETY_INTERSTITIAL_FOR_IP_DESTINATIONS` | ❌ | Defaults to `true` |
| `APP_URLS_PROTECTION_SAFETY_INTERSTITIAL_FOR_HTTP_DESTINATIONS` | ❌ | Defaults to `true` |
| `APP_URLS_PROTECTION_SAFETY_INTERSTITIAL_FOR_SUSPICIOUS_DESTINATIONS` | ❌ | Defaults to `true` |
| `APP_URLS_PROTECTION_BLOCKED_HOSTS` | ❌ | Comma-separated destination hosts to block, including subdomains. |
| `APP_MODERATION_ADMIN_USER_IDS` | ❌ | Comma-separated user IDs allowed to disable reported links manually. |
| `APP_MODERATION_AUTO_INTERSTITIAL_REPORT_THRESHOLD` | ❌ | Defaults to `1` report in the auto-action window. |
| `APP_MODERATION_AUTO_DISABLE_REPORT_THRESHOLD` | ❌ | Defaults to `3` reports in the auto-action window. |
| `APP_MODERATION_AUTO_ACTION_WINDOW_HOURS` | ❌ | Defaults to `24` |
| `CORS_ALLOWED_ORIGINS` | ❌ | Defaults to HTTP origins on `localhost` and `127.0.0.1` at ports 3000, 3001 and 3010 |
| `CORS_ALLOWED_ORIGIN_PATTERNS` | ❌ | Defaults to `http://localhost:*` and `http://127.0.0.1:*` |
| `RATE_LIMIT_ENABLED` | ❌ | Defaults to `true` |
| `RATE_LIMIT_TRUSTED_PROXIES` | ❌ | Comma-separated trusted proxy CIDRs/IPs for `X-Forwarded-For` handling |
| `RATE_LIMIT_BUCKET_CACHE_MAX_SIZE` | ❌ | Defaults to `100000` |
| `RATE_LIMIT_BUCKET_CACHE_EXPIRE_MINUTES` | ❌ | Defaults to `10` |
| `RATE_LIMIT_AUTH_CAPACITY` | ❌ | Defaults to `20` |
| `RATE_LIMIT_AUTH_REFILL_TOKENS` | ❌ | Defaults to `20` |
| `RATE_LIMIT_AUTH_REFILL_MINUTES` | ❌ | Defaults to `1` |
| `RATE_LIMIT_PUBLIC_CREATE_CAPACITY` | ❌ | Defaults to `30` |
| `RATE_LIMIT_PUBLIC_CREATE_REFILL_TOKENS` | ❌ | Defaults to `30` |
| `RATE_LIMIT_PUBLIC_CREATE_REFILL_MINUTES` | ❌ | Defaults to `1` |
| `RATE_LIMIT_PUBLIC_REDIRECT_CAPACITY` | ❌ | Defaults to `240` |
| `RATE_LIMIT_PUBLIC_REDIRECT_REFILL_TOKENS` | ❌ | Defaults to `240` |
| `RATE_LIMIT_PUBLIC_REDIRECT_REFILL_MINUTES` | ❌ | Defaults to `1` |
| `RATE_LIMIT_FRONTEND_LOGS_CAPACITY` | ❌ | Defaults to `30` |
| `RATE_LIMIT_FRONTEND_LOGS_REFILL_TOKENS` | ❌ | Defaults to `30` |
| `RATE_LIMIT_FRONTEND_LOGS_REFILL_MINUTES` | ❌ | Defaults to `1` |
| `RATE_LIMIT_AUTHENTICATED_API_CAPACITY` | ❌ | Defaults to `120` |
| `RATE_LIMIT_AUTHENTICATED_API_REFILL_TOKENS` | ❌ | Defaults to `120` |
| `RATE_LIMIT_AUTHENTICATED_API_REFILL_MINUTES` | ❌ | Defaults to `1` |
| `CACHE_MAX_SIZE` | ❌ | Defaults to `10000` |
| `CACHE_EXPIRE_MINUTES` | ❌ | Defaults to `30` |
| `CACHE_NAMES` | ❌ | Defaults to `urlMappings` |
| `LOG_LEVEL_ROOT` | ❌ | Defaults to `WARN` |
| `LOG_LEVEL_APP` | ❌ | Defaults to `INFO` |
| `LOG_LEVEL_HTTP_ACCESS` | ❌ | Defaults to `WARN` |
| `LOG_SLOW_REQUEST_THRESHOLD_MS` | ❌ | Defaults to `1000` |
| `LOG_MAX_FILE_SIZE` | ❌ | Defaults to `10MB` |
| `LOG_MAX_HISTORY` | ❌ | Defaults to `30` |

Copy [`.env.example`](.env.example) for local development. The
[application properties](src/main/resources/application.properties) define defaults
for unset variables.

### Optional integrations

- **Email.** Configure an SMTP host and credentials for outbound mail. SMTP defaults to port 587
  and requires STARTTLS. Set `APP_AUTH_EMAIL_VERIFICATION_ENABLED=true`
  to require a six-digit code at sign-up. Codes expire after ten minutes by default.
  Enable `APP_URLS_EXPIRATION_REMINDERS_ENABLED` separately for reminder emails.
- **Google sign-in.** Set `GOOGLE_OAUTH_CLIENT_ID` and `GOOGLE_OAUTH_CLIENT_SECRET`
  on the server. Register the exact `GOOGLE_OAUTH_REDIRECT_URI` with Google.
  It defaults to `http://localhost:3000/auth/google/callback`. Use the same client ID
  in the [frontend](../frontend/README.md#optional-integrations).
- **Turnstile.** Configure `TURNSTILE_SECRET_KEY` on the backend and enable
  `TURNSTILE_ENABLED`. Match the `TURNSTILE_AUTH_ENABLED` and
  `TURNSTILE_URL_CREATE_ENABLED` flags to the corresponding frontend settings.

### Rate limiting

Each request category has its own token bucket.

- `auth`: public auth endpoints, keyed by client IP
- `public_create`: `POST /api/v1/urls`, keyed by client IP
- `public_redirect`: short-link redirects, keyed by client IP
- `frontend_logs`: browser log ingestion, keyed by client IP
- `authenticated_api`: authenticated API traffic, keyed by `userId` when available, otherwise by client IP

429 responses include `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, and structured JSON metadata including `code`, `requestId`, and `retryAfterSeconds`.

### Structured logs

For structured JSON logs in production, enable the `json-logs` Spring profile. Example:

```bash
SPRING_PROFILES_ACTIVE=json-logs
```

## Logging

- Default levels: `root=WARN`, `com.zufar.urlshortener=INFO`, `http.access=WARN`.
- INFO is reserved for important receipts such as `auth_sign_in_succeeded`, `auth_sign_up_completed`, `short_url_created`, and `short_url_deleted`.
- WARN is used for degraded or abnormal conditions such as `rate_limit_exceeded`, short-code collisions, slow requests, and failed email delivery fallback.
- Successful routine requests are not emitted at INFO by the access logger. Only slow requests, 4xx, and 5xx are surfaced by default.
- Every request gets `X-Correlation-ID` and `X-Request-ID`; use those fields to trace a single incident across logs.
- Never log raw passwords, JWTs, verification codes, full URLs with query strings, cookies, or authorization headers.
- If you temporarily need more detail, raise specific package logger levels rather than enabling DEBUG globally.

If runtime log-level control is enabled in another environment via the Actuator loggers endpoint, keep that endpoint protected and do not expose it publicly.

---

## Readiness diagnostics

Database readiness keeps the public UP/DOWN response and bounded ping unchanged.
Micrometer records check duration and a fixed failure category (DNS, timeout,
connection, authentication, unhealthy response or unexpected). Each failure
counter starts at zero so monitoring can see the first increment after a scrape.
Logs record category changes without provider messages, addresses or credentials.
Liveness remains independent of MongoDB.

## Link management consistency

The account list returns unexpired links newest first, using the short code as
a stable tie-breaker. An edit or deletion must still match the owner and
creation time of the active mapping that was authorized. A concurrent change
can return 409 `URL_CHANGED` on edit. Reload the link before deciding whether
to retry. Saving an unchanged destination remains successful.

## Concurrent moderation and redirect validation

Disabling a link updates only its moderation fields. It preserves concurrent
click counts, QR scans and destination edits, and cannot recreate a deleted
mapping. Redirect validation additionally matches the inspected destination so
an older invalid snapshot cannot disable a subsequently repaired URL.
The moderation audit and returned response both identify the reloaded current
destination, so a concurrent edit cannot leave a misleading old host in the
security audit record.

---

## 🤝 Contributing

🎉 Contributions are welcome.

| 🎯 Situation | 🚀 Action |
|---|---|
| 🐛 Found a bug | [Open an issue](https://github.com/Sunagatov/URL-Shortener/issues/new) with the `bug` label |
| 💡 Want a feature | [Propose a feature](https://github.com/Sunagatov/URL-Shortener/issues/new) with a use case |
| 👨💻 Ready to code | Browse [open issues](https://github.com/Sunagatov/URL-Shortener/issues) and agree on scope first |
| 🔧 Big change | Comment on the issue before writing code — tickets may have hidden constraints |

---

## 📄 License

📜 [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) — free for educational and personal use with author attribution. Commercial use requires explicit written permission from the author ([zufar.sunagatov@gmail.com](mailto:zufar.sunagatov@gmail.com)).

---

## 📞 Contact

- 💬 **Telegram community:** [Zufar Explained IT](https://t.me/zufarexplained)
- 👤 **Personal Telegram:** [@lucky_1uck](https://t.me/lucky_1uck)
- 📧 **Email:** [zufar.sunagatov@gmail.com](mailto:zufar.sunagatov@gmail.com)
- 🐛 **Issues:** [GitHub Issues](https://github.com/Sunagatov/URL-Shortener/issues)

❤️
