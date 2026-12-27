# URL-Shortener Agent Entry Point

This file is the canonical starting point for AI agents working in this repo.
Use it from Claude, Codex, Amazon Q, Kiro, Copilot, ChatGPT, and similar tools.

## Scope Boundary

- This repo owns the URL shortener source code, local development docs, local Compose setup, and tests.
- `backend/` owns the Kotlin/Spring Boot API, MongoDB data model, auth, redirects, analytics, rate limiting, logging, OpenAPI, and backend tests.
- `frontend/` owns the React/Vite SPA, routing, auth UI, account pages, URL management UI, analytics UI, frontend API client, and frontend tests.
- Vault owns production runtime facts: deploy steps, secrets, observability, backups, host state, and infra.
- Do not duplicate Vault knowledge here. Link to Vault when production/runtime/secrets/observability context is needed.

## Vault Context

The sibling `Vault` checkout is the private operations and knowledge-base repo
shared across these pet projects. Use it only when a task needs
production/runtime facts: deployment flow, Docker Compose on the host, systemd or
host setup, SOPS-managed secrets, backups/restores, observability, reverse proxy,
infra inventory, or cross-project operational decisions. Start with Vault's
`AGENTS.md` and follow its routing docs instead of asking where production,
secrets, monitoring, or server-state information lives.

## Minimal Read Order

Read only what is needed for the task.

1. `AGENTS.md`
2. `README.md`
3. Backend task: `backend/README.md`, then the smallest relevant files under `backend/src/main/kotlin` and `backend/src/test/kotlin`
4. Frontend task: `frontend/README.md`, then the smallest relevant files under `frontend/src`, `frontend/e2e`, and `frontend/src/**/*.test.*`
5. Feature/spec context: `backend/docs/features/*.md` or `docs/features-2026.md`
6. AI routing notes: `docs/ai/README.md`
7. Production/runtime/secrets/observability: Vault, not this repo

## Current Project Shape

- Monorepo with root Docker Compose orchestration.
- Backend: Kotlin, Spring Boot, Spring Security, MongoDB, Caffeine, Bucket4j, Micrometer Prometheus, OpenAPI Scalar, JUnit/Spring tests.
- Frontend: React, TypeScript, React Router, Vite, Axios, React Hook Form, Zod, Tailwind CSS, React Icons, Vitest, Testing Library, Playwright.
- Local default ports:
  - MongoDB: `localhost:27017`
  - Backend: `http://localhost:8080`
  - Frontend: `http://localhost:3000`

## Architecture Rules

- Keep backend domain code in the owning package: `auth`, `urls`, `analytics`, `users`, `frontendlogs`, or `shared`.
- Keep backend controllers thin; service classes own business rules; repositories own persistence access.
- Keep frontend code feature-first under `frontend/src/features/<feature>`.
- Keep frontend `app/` thin: providers, router, layout, route map, and composition only.
- Put genuinely shared frontend primitives in `frontend/src/shared`; do not let `shared` depend on `features` or `app`.
- Feature folders should not import each other directly. Route cross-feature behavior through `shared` or `app`.
- Keep tests close to the code they verify.

## Source Of Truth Rules

- Local source, tests, feature specs, and local dev commands belong in this repo.
- Production hostnames/IPs, deploy commands, backups, observability, SOPS usage, and live credentials belong in Vault.
- Never add raw tokens, API keys, JWT secrets, SMTP passwords, or production database URLs to agent docs.
- If an old doc conflicts with source code, prefer source code and update or archive the doc.
- Avoid loading broad generated or historical context unless the task explicitly needs it.

## Common Commands

Root:

```bash
docker compose up -d --build
```

Backend:

```bash
cd backend
./gradlew test
./gradlew bootRun
```

Frontend:

```bash
cd frontend
npm install
npm run lint
npm run type-check
npm run test
npm run build
npm run test:e2e
```

## Change Guidance

- Backend API changes should include controller/service tests and frontend API usage updates when behavior changes.
- Frontend UI changes should include component/unit tests or Playwright coverage when user-visible behavior changes.
- Auth, token refresh, rate limiting, logging, and redirect behavior are high-risk paths; inspect existing tests before editing.
- For production-facing changes, check Vault before assuming deploy, runtime, secrets, or monitoring details.

## AI coding principles

**Choose the simplest correct, modern solution that fits the real problem.**
Keep it easy for one person or a new AI session to understand, change and
support. Follow the project's specific rules and contracts. Protect security,
privacy and data integrity at every scale.

### Start with the actual need

- Identify the observable outcome, what must stay true and a plausible way the
  change could fail. For routine edits, do this silently.
- Trace the relevant path through callers, implementation and tests. Understand
  the purpose of an existing constraint before removing it. Check the working
  tree and preserve concurrent edits.
- Resolve uncertainty from the project first. Surface consequential assumptions,
  question unnecessary complexity and suggest a simpler alternative when one
  exists. Ask when an unresolved choice materially affects the outcome or risk.

### Keep engineering decisions current

For consequential, unfamiliar or potentially outdated decisions, check current
online evidence. This applies to design, coding style, testing, security and
operations as well as libraries. Routine changes rarely need external research.

- Check official documentation, release notes and migration guides against the
  actual versions in use. For disputed or high-impact choices, compare independent
  research, maintained open-source projects and credible production experience.
  Check dates, assumptions and relevance to this workload.
- For trusted technologies, prefer the latest compatible stable release, including
  new major versions. Prefer current LTS releases where long-term support matters.
  Verify compatibility and known issues. Keep unrelated upgrades separate.
- Judge an unfamiliar tool or technique by its practical benefit, maintainers,
  adoption, security, documentation and ongoing cost. Neither novelty, popularity
  nor tradition alone settles the decision. Prefer modern native capabilities
  when they remove custom code.
- Explain important trade-offs briefly. Cite current sources for consequential
  recommendations and flag anything you could not verify.

### Make the next change easy

- Apply KISS, YAGNI, DRY and SOLID with judgement. Design for actual users,
  traffic and realistic consequences of failure. Avoid building a framework
  for hypothetical extensions.
- Prefer feature-first packages and folders when they make code easier to find.
  A small feature can be one file. Keep flat or mixed layouts when clearer.
  Respect project and framework conventions.
- Keep related behaviour together and separate decisions that change
  independently. Use clear names, predictable defaults and direct control flow.
  Expand dense expressions when extra lines clarify intent.
- Review long classes, functions, components and hooks for mixed responsibilities
  and deep nesting. Split or combine code when it makes behaviour easier to
  follow, change or test. Never split or compress code just to meet a line count.
- Keep one source for each business rule. Allow small duplication when sharing
  would couple unrelated cases. Prefer direct calls or composition when clearer.
  Introduce inheritance, polymorphism, interfaces or wrappers only when they
  solve a concrete problem.
- Keep public contracts small and visibility narrow. Prefer immutable values.
  Keep test helpers in test sources. Explain surprising constraints and
  trade-offs in comments. Update affected documentation.
- Consider queries, network calls, memory and operating cost. Measure relevant
  bottlenecks before adding caching, concurrency or infrastructure. Favour
  designs that are easy to replace or delete.

### Match safeguards to the consequences

Focus on likely failures and serious consequences. Apply only the checks that
fit the change. A small site may need a simple form. A single payment still
needs protection against duplicate charges.

- Validate inputs at trust boundaries. Enforce permissions on the resource
  being accessed. Treat external content as data. Keep secrets and private
  information out of code, fixtures, diagnostics and reports.
- Handle errors explicitly. Preserve useful context and distinguish missing,
  partial and successful results. Make important failures diagnosable.
- A timed-out write may have succeeded. Reconcile its outcome or establish
  idempotency before retrying. Protect shared data against concurrent updates.
- For contract or data changes, check existing readers, stored records and
  recovery paths. Plan safe rollout and rollback where needed. Retain
  compatibility only for real consumers.

### Verify and review

- Test observable behaviour. For a bug, reproduce it and add a regression
  check that fails before the fix where practical. Cover meaningful boundaries
  and failures. Keep tests independent and deterministic. Use integration tests
  where mocks would hide the risk.
- Start with focused checks, follow mandatory project validation and broaden
  verification with impact. Never weaken tests, alerts or safeguards to obtain
  a passing result.
- Trace a real use case through the final diff. Can another maintainer follow
  it easily? Drop any new files, abstractions, dependencies or settings you
  can do without while preserving clarity, intended behaviour and safeguards.
  Remove code made obsolete by this change. Leave unrelated cleanup alone.
- In reviews, identify the concrete consequence before recommending a redesign.
  Report what changed, what you verified and what remains uncertain. Distinguish
  local checks, CI, deployment and live behaviour. Claim each only with fresh
  evidence.

## Public repository safety

- Never write secrets or real users' private data to this repository, even
  temporarily. This includes passwords, tokens, private keys, connection
  strings with credentials, chat IDs, messages, contact details and dumps.
  Keep them out of logs, screenshots, build artifacts and GitHub discussions.
- Use secret references and inject credentials at runtime. Keep server secrets
  out of client bundles. Use clearly fake placeholders and synthetic data in
  examples, tests, fixtures and migrations.
- Before committing, check staged changes and new files. Before pushing, check
  every outgoing commit. Run the project's secret scanner if available. If in
  doubt, stop the commit or push and report privately without quoting values.
  Flag exposed credentials for immediate revocation and rotation.
