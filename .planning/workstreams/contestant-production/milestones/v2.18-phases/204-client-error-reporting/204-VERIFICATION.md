---
phase: 204-client-error-reporting
verified: 2026-12-02T12:10:00Z
status: passed
score: 3/3 roadmap success criteria verified (plus 31/31 plan must-have truths)
overrides_applied: 0
deferred:
  - truth: "A client error is seen in the hosted (CloudWatch) log and, where staging forwards analytics to PostHog, as an $exception event in PostHog"
    addressed_in: "Phase 210"
    evidence: "Phase 210 SC2: 'a client error is seen in the hosted log and, where staging forwards analytics to PostHog, as an `$exception` event in PostHog (operator decision 2026-12-01)'; Phase 204 Operator line: 'Seeing the records in the hosted log is part of the runbook rehearsal in Phase 210'"
---

# Phase 204: Client Error Reporting Verification Report

**Phase Goal:** An operator sees in the server log the runtime errors candidates and voters hit in their browsers, without collecting personal data.
**Verified:** 2026-12-02T12:10:00Z, worktree `/home/user/vaa-wt/merge`, branch `gsd/v2.18-wave-b-merge`, HEAD `bc2bc3db3`
**Status:** passed (two advisories, below)
**Re-verification:** No — initial verification

## Goal Achievement

### Observable Truths (roadmap contract)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | An error thrown in the browser in the Contestant App and in the Voter App, and an unhandled promise rejection, each appear in the server log with the build id and the route id | ✓ VERIFIED | `hooks.client.ts` `init` → `installClientErrorReporter()` (window `error` + `unhandledrejection`), `handleError` → `reportNavigationError` for status ≥ 500; reporter posts to `/api/client-error`; `routes/api/client-error/+server.ts` → `runtime.ts` → `handler.ts` writes one JSON line to `process.stderr`. `tests/e2e-runs/waveB-final-full/devserver.log` holds the 7 probe lines read directly by this verifier: voter `error` + `rejection` with `routeId "/(voters)/elections"`, contestant `error` + `rejection` with `routeId "/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]"`, each with `build` = `clientBuild` = `1796209602113`; the spec checks `build` against `GET /api/health`. |
| 2 | The logged record holds no answer, address, name, token or query string, shown by a test that throws an error carrying such data and inspects the record | ✓ VERIFIED | E2E test `the record holds no answer, address, name, token or query string` (opens the page with `?email=…&name=…`, throws an `Error` subclass, a `TypeError` and a string rejection carrying name/address/email/answer/JWT/URL-with-query, asserts against both the POST bodies and every `Client error` line). Lines in the full-run log: `{"type":"Probe…Error","message":""}`, `{"type":"TypeError","message":"probe mhrljswdkknt [value] [email] [token] [url]"}`, `{"type":"NonError","message":""}`. Unit layer: `scrub.test.ts`, `handler.test.ts` (mutant: raw message copy fails 2 cases, per 204-01 SUMMARY). |
| 3 | A burst of client errors is rate-limited at the endpoint, and the consent position is written down | ✓ VERIFIED | `rateLimit.ts` token bucket (60, 1/s, timer-free), single process-wide instance in `runtime.ts`; handler answers 429 and writes a `Client error reports dropped` line before the next accepted report. `runtime.test.ts:62` drives the real exported runtime past capacity; `handler.test.ts:212` the same at handler level. Consent position: docs `deployment/operations/+page.md` § Client errors → `### Consent` (four reasons + residual risk, Firefox `URL` example) and `### PostHog` (no consent for the leg, `Sec-GPC` not forwarded). |

**Score:** 3/3 roadmap truths verified. All plan must-have truths of 204-01..04 checked against code; none failed.

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | Record seen in the hosted CloudWatch log; `$exception` seen arriving in PostHog | Phase 210 | Phase 210 SC2; operator ruling § 1 (2026-12-01) |

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/frontend/src/lib/clientErrors/clientErrorReport.ts` | Vocabulary, limits, patterns | ✓ VERIFIED | Limits match docs (10/page, 2048 B, 4096 B, 60 burst, 1/s, 300 chars, 5 frames) |
| `apps/frontend/src/lib/clientErrors/scrub.ts` | Shared scrubber, zod strict parse | ✓ VERIFIED | Engine-class-only messages, first line only, 7 redactions, allowlisted route id, build pattern, strict object |
| `apps/frontend/src/lib/clientErrors/reporter.ts` | Browser reporter | ✓ VERIFIED | Never reads URL/query/cookies; `credentials: 'omit'`, keepalive; drops opaque/foreign-origin/AbortError; dedupe + cap; frames parsed after the message |
| `apps/frontend/src/hooks.client.ts` | `init` + `handleError` | ✓ VERIFIED / WIRED | Red run with this wiring reverted: 5/5 failed |
| `apps/frontend/src/lib/server/clientErrors/{handler,runtime,rateLimit,toExceptionEvent}.ts` | Judge, write, limit, PostHog mapping | ✓ VERIFIED | Reads only 5 named headers; no client address; `forward` only when `sec-gpc` absent |
| `apps/frontend/src/lib/server/http/readCappedBody.ts` | Shared capped reader | ✓ VERIFIED | Used by handler and relay |
| `apps/frontend/src/routes/api/client-error/+server.ts` | Endpoint | ✓ VERIFIED | Destructures only `request`, `url` |
| `tests/tests/specs/ops/client-error-reporting.spec.ts` + project in `playwright.config.ts` | 5-test E2E project | ✓ VERIFIED | In `PERM_CHAIN_ANCHOR`; `E2E_DEVSERVER_LOG` passed by `e2e-run.sh:1516` |
| Docs (operations § Client errors, frontend intro, `tests/README.md`, `CLAUDE.md`) | Operator docs | ✓ VERIFIED | Logs Insights query present |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| `hooks.client.ts` | `reporter.ts` | `init` → `installClientErrorReporter`; `handleError` → `reportNavigationError` | WIRED |
| `reporter.ts` | `/api/client-error` | `fetch(CLIENT_ERROR_PATH, POST, keepalive, omit)` | WIRED (E2E 204s) |
| `+server.ts` | `runtime.ts` → `handler.ts` | `handleClientErrorRequest(request, url.origin)` | WIRED |
| `runtime.ts` | stderr | `process.stderr.write(line)` | WIRED (lines in devserver.log) |
| `runtime.ts` | PostHog queue | `forward` → `toExceptionEvent` → `enqueueClientErrorEvents` (no-op unless `ANALYTICS_PROVIDER=posthog`) | WIRED (unit); arrival deferred to 210 |

### Data-Flow Trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|----------|------|--------|-----------|--------|
| Log line `attributes.build` | server `version` | `$app/environment` | yes, equals `/api/health` build | ✓ FLOWING |
| Log line `attributes.routeId` | `page.route.id` at report time | SvelteKit `$app/state` | yes, both apps | ✓ FLOWING |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| Phase unit suites | `yarn vitest run src/hooks.client.test.ts src/lib/clientErrors src/lib/server/clientErrors src/lib/server/http src/routes/api/client-error src/lib/server/analytics` | 367/367 passed | ✓ PASS |
| Full run is current | `git diff --stat f764804..HEAD -- . ':!.planning'` | empty; run's `worktree-status.txt` clean | ✓ PASS |
| Full run green | `results.json` of `waveB-final-full` | 872 expected, 0 unexpected, 0 flaky, 0 skipped; exit 0, wrapper-exit 0, no VOID marker; `client-error-reporting` 5/5 | ✓ PASS |
| Red first | `waveB-204-03-red` (`hooks.client.ts` modified, HEAD `5eeccd496`) | `client-error-reporting` 5/5 failed, 0 `Client error` lines | ✓ PASS |
| Green targeted | `waveB-204-03-green` | 9/9 passed (5 project + 4 deps), 7 lines | ✓ PASS |
| Drop line not triggered by suite | grep `Client error reports dropped` | 0 in both green runs | ✓ (informational) |
| Scrubber frame check (ad hoc) | `FRAME_PATTERN` against page-path frames | accepts `/en/contestant/candidate/<uuid>:31:12` and `/x/matti.meikalainen@example.org:1:1` | ⚠ see Advisory A |

E2E not re-run by this verifier (instruction); evidence read from the run directories.

### Probe Execution

Not applicable: the phase declares no `probe-*.sh` scripts.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| OPS-03 | 204-01..04 | Client-side runtime errors in the Contestant and Voter Apps reach the server's log with the build id and route, with no personal data | ✓ SATISFIED | Truths 1–3. REQUIREMENTS.md still shows `[ ]`/Pending — tick at phase close. |

No orphaned requirements.

### Privacy Review

- **Scrubber removes:** non-engine messages entirely; engine messages to first line, then URLs, quoted spans, emails, JWTs, UUIDs, 20+ token runs, 4+ digit runs, cut to 300; route id only if an allowlisted page route (placeholders only); build id by pattern; frames only same-origin, path-only (no host/query/fragment), function name without spaces. Run in the browser and again on the server; zod `strictObject` refuses extra fields.
- **Not read:** client address (`getClientAddress` not destructured; guarded by `noAddressOrAgent.test.ts`), user agent, cookies (`credentials: 'omit'`), URL/query of the page.
- **Sec-GPC:** the server-log record ignores it by documented design (consent reasons 1–4); the PostHog leg is skipped for any request carrying `sec-gpc` (any value), tested by `handler.test.ts:263` with a mutant seen failing. PostHog events carry no visit id, random `distinct_id`, `$process_person_profile: false`, `$geoip_disable: true`.
- **Write-failure logging** logs a count only; a failed forward is not logged.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| phase files | — | `TBD`/`FIXME`/`XXX` | none found | — |
| `scrub.ts` (`FRAME_PATTERN`/`safeFrames`) | 56–57 | frame paths not redacted | ⚠️ Warning | Advisory A |

### Advisories (non-blocking)

**A. Frame paths can carry the page path, contradicting the docs' "never recorded: the page's URL … route parameters".** A stack frame whose script is the page document itself (inline script, e.g. SvelteKit's bootstrap calling `kit.start`) has the page URL as its filename; `sameOriginPath` keeps its pathname and `FRAME_PATTERN` admits it (allows `-`, hex, `@`, `%`). So a frame like ` /en/contestant/candidate/<entity uuid>:31:12` reaches the log and, on PostHog deployments, PostHog; the UUID rule is applied to messages, not frames. Realistic data is a route parameter (the candidate's own entity id in the Contestant App), plus the locale; no route takes a free-text name, so SC2's listed items stay out. Suggested fix: keep only frames whose path ends in a script extension (`.js|.mjs|.ts|.svelte`), or apply the UUID/email/digit redactions to frame paths; add a `scrub.test.ts` case.

> **Resolution (2026-12-02, commit `3bf152326`):** both suggestions applied in the shared scrubber. `FRAME_PATTERN` now requires a script-extension path (`.js|.mjs|.cjs|.ts|.mts|.cts|.jsx|.tsx|.svelte`), so page-document frames are dropped; `safeFrames` redacts emails (per path segment), JWTs and UUIDs in kept paths, idempotently. Unit tests red then green; frontend unit suite, check, eslint/prettier clean; targeted `client-error-reporting` run green 5/5 (`tests/e2e-runs/waveB-204-frames-green`). Docs unchanged. Evidence: `evidence/204-frames-fix.md`.

**B. Dev server only:** Vite 8's `server.forwardConsole` echoes raw unhandled browser errors into the dev server log (`[vite] (client) [Unhandled error] … Matti Meikäläinen … token=abcdef`, 3 lines per run in `waveB-final-full/devserver.log` and `waveB-204-03-green/devserver.log`). Not the phase's record and absent in the adapter-node production build, but the E2E run directories hold the planted strings, and the spec's last check scans only `Client error` lines, so it would not notice a production-side echo of this kind either. Informational.

### Human Verification Required

None for this phase (Operator: none). Hosted-log and PostHog arrival are deferred to Phase 210's attended session.

### Gaps Summary

No gaps. The browser reporter, endpoint, scrubber and rate limit exist, are wired and are proven end to end in both apps by a red-then-green project and a current green full run (872/872). The consent position is written. Two advisories: page-path frames can carry route parameters (A, worth a small follow-up), and the Vite dev echo (B, dev only).

---

_Verified: 2026-12-02T12:10:00Z_
_Verifier: Claude (gsd-verifier)_
