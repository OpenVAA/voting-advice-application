---
created: 2026-11-28
title: Report client-side runtime errors to the server
area: frontend
tags: [voter, contestant, admin, frontend, improvement]
keywords: [error-logging, client-errors, handle-error, observability, unhandledrejection]
source: "GitHub issue #533"
github_issues: [533]
files:
  - apps/frontend/src/hooks.client.ts
  - apps/frontend/src/hooks.server.ts
  - apps/frontend/src/routes/api/usage/+server.ts
  - apps/frontend/src/lib/server/analytics/relay.ts
resolves_phase: 204
status: completed
completed: 2026-12-02
completed_by: Phase 204 (plans 204-01..204-04)
resolution: "Phase 204 reports client errors to the server log; closed on the green full run tests/e2e-runs/waveB-final-full (872/872, 2026-12-02)"
---

# Report client-side runtime errors to the server

## Origin

Converted from GitHub issue [#533 feat: runtime error logging](https://github.com/openvaa/voting-advice-application/issues/533) on 2026-11-28.

## Problem

Unexpected errors in the browser (CSR) are invisible to operators. `apps/frontend/src/hooks.client.ts` has no `handleError` export and nothing listens for `window.onerror`/`unhandledrejection`; only server errors reach the logs via `hooks.server.ts` `handleError`.

## Solution

Add a client `handleError` plus global listeners that post a minimal, privacy-safe record (route id, error name/message, user agent class, app version; no answers or addresses) to a first-party endpoint, rate-limited, which writes it through the server logger — or reuse the analytics relay (`/api/usage`, `lib/server/analytics`) as a dedicated event type. Decide whether consent is needed for a count-only model.

## Resolution (Phase 204, 2026-12-02)

Closed by Phase 204 on the green full run `tests/e2e-runs/waveB-final-full` (872/872, exit 0, no void marker; `client-error-reporting` 5/5).

- **Record and endpoint (204-01):** a closed vocabulary and scrubber (`apps/frontend/src/lib/clientErrors/`), a capped body reader shared with the analytics relay, a token bucket, and `POST /api/client-error`, which writes one JSON `Client error` line (build id, route id, kind, error type, a redacted engine message, path-only frames) to stderr; bursts get 429 and a `Client error reports dropped` line.
- **PostHog leg (204-02):** with `ANALYTICS_PROVIDER=posthog` each accepted report is also queued to PostHog as an `$exception` event, never for a request carrying `Sec-GPC`.
- **Browser (204-03):** `hooks.client.ts` installs `error` / `unhandledrejection` listeners in `init` and reports unexpected navigation errors from `handleError`; the `client-error-reporting` E2E project proves a thrown error and a rejection in the Voter and Contestant Apps reach the log with build and route, and that a record carrying an answer, address, name, token or query string holds none of them (red 5/5 with the hooks unwired, `tests/e2e-runs/waveB-204-03-red`; green `waveB-204-03-green`).
- **Docs and consent (204-04):** the operations page's `## Client errors` section states the record, the limits, the consent position with its residual risk, and a Logs Insights query.
- **First read of the channel:** the full run's dev-server log holds 7 `Client error` lines, all probes; no real client error the suite raises was reported (`evidence/204-04-full-run.md`).
