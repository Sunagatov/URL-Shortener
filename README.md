# URL Shortener

A Kotlin and React application for creating short links, managing them in an account and inspecting usage analytics.

[Changelog](CHANGELOG.md)

<p>
  <a href="https://buymeacoffee.com/lucky_1uck">
    <img src="https://img.shields.io/badge/Support_the_project-FFDD00?style=for-the-badge&amp;logo=buymeacoffee&amp;logoColor=black" alt="Support the project" width="260" height="40">
  </a>
</p>

[Create a short link at zuf.uk](https://zuf.uk/) · [Frontend](frontend) · [Backend](backend) · [Python API tests and compatibility notes](https://github.com/Sunagatov/URL-Shortener-QA#compatibility)

## Features

- Public short links with optional custom aliases and expiry dates.
- Account registration, sign-in and authenticated link management.
- Link analytics, safety confirmation pages and optional email reminders before expiry.
- Request validation, policy-based rate limiting and configurable abuse safeguards.
- A React account interface with unit/component and end-to-end tests.

## Stack

| Layer | Technology |
| --- | --- |
| Backend | Kotlin 2.4.21, Java 25, Spring Boot 4.1.2, Spring Security |
| Database | MongoDB 7 |
| Frontend | React 19, TypeScript, Vite |
| Tests | JUnit/Spring tests, Vitest, Testing Library, Playwright |

## Start the local stack

Install Docker with Compose. From the repository root:

```bash
cp backend/.env.example backend/.env.local
```

Edit the local file to supply the values required by the backend, including a
JWT signing secret of at least 32 bytes. Root Compose reads `backend/.env.local`
and overrides the MongoDB URI to use the database container. Then start the stack:

```bash
docker compose up -d --build
```

| Service | Local address |
| --- | --- |
| Frontend | `http://localhost:3000` |
| Backend | `http://localhost:8080` |
| MongoDB | `localhost:27017` |

On Windows PowerShell, use `Copy-Item backend/.env.example backend/.env.local`
for the copy step. Email and external authentication/challenge integrations
need their own configuration. See the [backend settings](backend/README.md#optional-integrations)
and [frontend build settings](frontend/README.md#optional-integrations).

## Develop modules directly

Use JDK 25 for the backend and Node.js 22.22.2 or newer with npm for the frontend. CI and Docker use Node.js 26.

The root Compose stack publishes MongoDB on port `27017`. If you start MongoDB from `backend/` instead, use port `27018` by default. Set `MONGODB_URI` in `backend/.env.local` to match the database you started.

```bash
# Terminal 1, from backend/:
./gradlew bootRun

# Terminal 2, from frontend/:
npm ci
npm run dev
```

Use `gradlew.bat` on Windows. Direct backend startup needs MongoDB and its
environment variables configured independently of Compose. Set frontend
`VITE_BACKEND_REST_API_URL=http://localhost:8080` in your local frontend
environment when using the local API.

## Repository map

- [Backend README](backend/README.md): configuration, API, auth and rate-limiting details.
- [Frontend README](frontend/README.md): routes, scripts, browser tests and frontend conventions.
- [Feature documentation](backend/docs/features): API behaviour and safeguards.
- [Product feature notes](docs/features-2026.md): broader feature context.
- [Agent entry point](AGENTS.md): repository boundaries and focused development guidance.

## Checks

```bash
# backend/
./gradlew test

# frontend/
npm test
npm run type-check
npm run lint
npm run build
```

Playwright checks use `npm run test:e2e` from `frontend/` with the expected local
services available. See the [browser test instructions](frontend/README.md#testing).

## CI notification evidence

Completed source workflows publish structured results through
`.github/workflows/monitoring-inbox.yml` using short-lived GitHub workload identity.
No Google or Telegram credential is needed. Operational notification policy is
managed separately; ordinary successful CI runs do not send Telegram messages.
The [build workflow](.github/workflows/dev-branch-pr-deployment-pipeline.yml) checks pull requests to `development` and pushes to `development` and `master`.

## Licensing

See the [frontend licence](frontend/LICENSE) and [backend licensing terms](backend/README.md#-license) for the conditions on reuse.
