# URL Shortener Frontend

**A modern React frontend for URL shortening: fast, type-safe, and production-ready.**

[Community](https://t.me/zufarexplained) |
[Issues](https://github.com/Sunagatov/URL-Shortener/issues)

[![License: CC BY-NC 4.0](https://img.shields.io/badge/license-CC%20BY--NC%204.0-lightgrey.svg)](LICENSE)
[![GitHub Stars](https://img.shields.io/github/stars/Sunagatov/URL-Shortener)](https://github.com/Sunagatov/URL-Shortener/stargazers)
[![GitHub Forks](https://img.shields.io/github/forks/Sunagatov/URL-Shortener?style=social)](https://github.com/Sunagatov/URL-Shortener/network/members)
[![Contributors](https://img.shields.io/github/contributors/Sunagatov/URL-Shortener)](https://github.com/Sunagatov/URL-Shortener/graphs/contributors)

---

## What this project is

URL Shortener Frontend is a React + TypeScript single-page application for the URL Shortener platform.

It allows users to:

- create shortened URLs
- sign up and sign in with email/password
- browse and manage their own URL mappings
- view URL details
- use authenticated account pages protected by route guards
- run unit, component, and Playwright E2E tests in a modern Vite-based setup

This project communicates with the URL Shortener backend via REST API.

---

## Tech stack

| Category               | Technology                |
| ---------------------- | ------------------------- |
| Language               | TypeScript 6              |
| Framework              | React 19                  |
| Routing                | React Router 7            |
| Forms and Validation   | React Hook Form 7 + Zod 4 |
| HTTP                   | Axios                     |
| Styling                | Tailwind CSS 4            |
| Icons                  | React Icons               |
| Build Tool             | Vite 8                    |
| Unit / Component Tests | Vitest + Testing Library  |
| E2E Tests              | Playwright                |

---

## Main routes

| Route                            | Purpose                           | Auth Required |
| -------------------------------- | --------------------------------- | ------------- |
| `/`                              | Public URL shortener landing page | No            |
| `/signin`                        | Sign-in page                      | No            |
| `/signup`                        | Sign-up page                      | No            |
| `/forgot-password` | Request a recovery email | No |
| `/reset-password` | Set a new password using a recovery link | No |
| `/verify-email` | Confirm an email address | No |
| `/auth/google/callback` | Complete Google sign-in | No |
| `/abuse` | Report abuse | No |
| `/account/analytics` | Link analytics | Yes |
| `/account/dashboard`             | Dashboard                         | Yes           |
| `/account/profile`               | User profile                      | Yes           |
| `/account/security`              | Security settings                 | Yes           |
| `/account/url-mappings`          | User URL list                     | Yes           |
| `/account/url-mappings/:urlHash` | URL details page                  | Yes           |

---

## Features

| Feature                  | Status          | Notes                                                     |
| ------------------------ | --------------- | --------------------------------------------------------- |
| Email/password sign up   | Implemented     | Client-side validation via Zod                            |
| Email/password sign in   | Implemented     | Token-based authentication flow                           |
| Protected account routes | Implemented     | `/account/*` routes are guarded                           |
| URL shortening           | Implemented     | Optional custom alias (3–30 letters, digits, hyphens or underscores)                      |
| User URL list            | Implemented     | Pagination and deletion flow                              |
| URL details page         | Implemented     | Uses canonical `expirationDate` field                          |
| Token refresh flow       | Implemented     | Axios-based refresh handling                              |
| Docker production image  | Implemented     | Nginx serves built assets                                 |
| Google sign-in           | Implemented     | State/S256 PKCE callback and explicit account linking with a configured client ID |
| Link analytics | Implemented | Account dashboard with a dedicated analytics page |
| Expiration reminders     | Implemented     | Optional verified-owner email within 24 hours of expiry; delivery requires SMTP |

---

## Account and link state

Replacing a signed-in session resets account views and creation drafts. Refreshing
only the access token keeps the draft. The dashboard and My URLs cancel superseded
loads and collapse duplicate hashes across pages. Offset pagination can still skip
rows during concurrent deletes. Refresh to resync the list.

Disabled links remain visible with their status and are excluded from bulk actions.
Destination icons are local so opening the list does not send domains to a favicon
service. Historical analytics rows without a current URL show “Link unavailable”.

The abuse form retains the submitted fields while a report is pending. Correcting
a field clears the previous receipt. Destination validation uses the browser's
serialized hostname to distinguish DNS names from bracketed IPv6 addresses.
The API performs the authoritative DNS and destination checks.

## Project structure

The frontend uses a feature-first structure. Code is grouped by product area such as authentication, account management, and URL management instead of global technical layers.

```text
src/
├── app/                    # App bootstrap, router, route map, cross-page layout
├── features/
│   ├── account/            # Account pages, profile API, security flow
│   ├── analytics/          # Account and per-link reports, filters, charts
│   ├── auth/               # Sign-in, sign-up, verification and password recovery
│   └── urls/               # URL creation, listing, details, deletion
├── shared/
│   ├── auth/               # Shared auth session, provider, hook, and persistence primitives
│   ├── api/                # Shared Axios client and cross-feature API hooks
│   ├── lib/                # Cross-cutting helpers such as API error parsing
│   ├── types/              # Shared TypeScript models
│   └── ui/                 # Reusable UI primitives
└── test/                   # Vitest setup helpers

e2e/                        # Playwright tests
```

### Structure rules

- Keep route pages, feature-specific API calls, local models, and feature-only helpers inside the owning feature.
- Move code into `shared/` only when it is genuinely reused and not tied to a single feature domain.
- Keep session persistence, auth token storage, and HTTP refresh mechanics in `shared/`, because multiple features and shared infrastructure depend on them.
- Load per-link analytics after the link details request succeeds. Cancel outstanding panels when filters or the selected link change.
- Feature folders must not import each other directly. Cross-feature behavior should go through `shared/` or `app/`.
- Keep `app/` thin. It should compose providers, layout, and routes, not own business logic.
- Route pages are lazy-loaded through the app router so account and auth screens are split out of the landing-page entry chunk.
- Keep tests close to the modules they verify. Route/page tests belong next to the route components, shared utility tests belong under `shared/`, and bootstrap tests belong under `app/`.
- `npm run lint` enforces the current architecture boundaries, especially that `shared/` cannot depend on `features/` or `app/`.
- Prefer `@/` imports over deep relative paths.

---

## Requirements

- Node.js 22.22.2+ (Node.js 26 LTS is used in CI and Docker)
- npm
- URL Shortener backend running and reachable

---

## Environment variables

Create `frontend/.env` alongside the frontend `package.json`.

```bash
VITE_BACKEND_REST_API_URL=http://localhost:8080
```

### Required variables

| Variable                         | Required | Description                      |
| -------------------------------- | -------- | -------------------------------- |
| `VITE_BACKEND_REST_API_URL` | Yes      | Origin of the backend REST API |

Use the backend origin without an `/api/v1` suffix. The client adds the API paths.

### Optional integrations

- **Google sign-in.** Set `VITE_GOOGLE_OAUTH_CLIENT_ID` and configure the
  [backend OAuth settings](../backend/README.md#optional-integrations).
  The callback path is `/auth/google/callback` on the frontend origin.
- **Turnstile.** Set `VITE_TURNSTILE_SITE_KEY` and enable
  `VITE_TURNSTILE_AUTH_ENABLED` or `VITE_TURNSTILE_URL_CREATE_ENABLED`
  for the flows that require a challenge.

Vite exposes these values in the browser bundle. Keep all secrets on the server.

When browser telemetry is enabled, failed requests and responses taking at
least two seconds are grouped by journey. Account and individual link reports
both use `http.analytics`. Link management uses `http.links`. Measurements omit
request URLs and aliases. The observer skips the collector itself for Fetch
and XMLHttpRequest, including requests with query parameters.
Restart Vite after local changes. For Docker builds, pass the values as build
arguments and rebuild the image.

---

## Dependency compatibility

Dependencies track stable releases. TypeScript stays on `~6.0.3` because the
latest `typescript-eslint` requires TypeScript `<6.1.0`; TypeScript 7 cannot be
installed with that supported peer range. Recheck that constraint before upgrading.

The `minimatch` override selects the patched 11.x release for the ESLint toolchain
(GHSA-g3hv-75wg-m249). Keep lint and the dependency audit passing when changing it.
Vitest matchers are registered through `@testing-library/jest-dom/vitest`.

## Local development

```bash
git clone https://github.com/Sunagatov/URL-Shortener.git
cd URL-Shortener/frontend
npm ci
npm run dev
```

The Vite dev server runs on:

```text
http://localhost:3000
```

---

## Available scripts

| Command                   | Description                            |
| ------------------------- | -------------------------------------- |
| `npm run dev`             | Start Vite dev server                  |
| `npm start`               | Alias for Vite dev server              |
| `npm run build`           | Type-check and build production assets |
| `npm run lint`            | Run ESLint architecture checks         |
| `npm run preview`         | Preview production build locally       |
| `npm run type-check`      | Run TypeScript type checks             |
| `npm run test`            | Run Vitest test suite                  |
| `npm run test:watch`      | Run Vitest in watch mode               |
| `npm run test:e2e`        | Run Playwright E2E tests               |
| `npm run test:e2e:ui`     | Run Playwright in UI mode              |
| `npm run test:e2e:headed` | Run Playwright in headed mode          |
| `npm run test:e2e:report` | Open Playwright HTML report            |
| `npm run format`          | Format source files with Prettier      |
| `npm run format:check`    | Check formatting                       |

---

## Testing

### Unit / component tests

```bash
npm run test
```

### E2E tests

Install the Chromium browser once for the current Playwright version.

```bash
npx playwright install chromium
npm run test:e2e
```

The [Playwright configuration](playwright.config.ts) starts its own Vite server
on port `3000`. Stop any server using that port first. The suite needs a
working backend for sign-in and link creation. It uses `http://localhost:8080`
unless you set `VITE_BACKEND_REST_API_URL` in the Playwright process environment.

Port 3001 is allowed by the default backend CORS settings. To use it instead
of port 3000, run this command in a POSIX shell.

```bash
PLAYWRIGHT_FRONTEND_PORT=3001 npm run test:e2e
```

---

## Production build

```bash
npm run build
```

The production bundle is generated in:

```text
build/
```

---

## Docker

Build from the directory containing this README. The browser uses the API
address embedded at build time. Start the backend on port 8080 and stop any
Vite server on port 3000 before starting Nginx.

```bash
docker build --build-arg VITE_BACKEND_REST_API_URL=http://localhost:8080 -t url-shortener-frontend .
docker run --rm -p 3000:80 url-shortener-frontend
```

Open `http://localhost:3000`. Rebuild the image if the API address changes.

---

## Authentication notes

- account pages are protected behind route guards
- sign-up requires `firstName`, `lastName`, `country`, `age`, `email`, and `password`
- sign-in uses email/password
- Google sign-in and account linking require the [optional integration](#optional-integrations)
- GitHub sign-in is unavailable
- users can edit their first name, last name, country and age on [the profile page](src/features/account/routes/UserAccountPage.tsx)

---

## Contributing

Contributions are welcome.

| Situation               | Action                                            |
| ----------------------- | ------------------------------------------------- |
| Found a bug             | Open an issue                                     |
| Want a feature          | Open an issue or discussion                       |
| Want to contribute code | Pick an issue and leave a comment before starting |
| Large change            | Align on approach first                           |

---

## License

[CC BY-NC 4.0](LICENSE)

Free for educational and personal use with attribution. Commercial use requires explicit written permission from the author.

---

## Contact

- Telegram community: [Zufar Explained IT](https://t.me/zufarexplained)
- Email: [zufar.sunagatov@gmail.com](mailto:zufar.sunagatov@gmail.com)
- Issues: [GitHub Issues](https://github.com/Sunagatov/URL-Shortener/issues)
