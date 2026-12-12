---
phase: 204
slug: client-error-reporting
status: complete
nyquist_compliant: true
wave_0_complete: true
created: 2026-11-30
---

# Phase 204 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest ^5.0.2 (frontend, jsdom), Playwright through the wrapper `tests/scripts/e2e-run.sh` |
| **Config file** | `apps/frontend/vitest.config.ts`; `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && yarn vitest run src/lib/clientErrors src/lib/server/clientErrors src/lib/server/http src/routes/api/client-error src/lib/server/analytics src/hooks.client.test.ts` |
| **Shared-stack lock** | Every `openvaa-stack-up`, `yarn db:*` and `tests/scripts/e2e-run.sh` runs inside `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c '...'`; evidence quotes the locked command |
| **Full suite command** | `yarn test:unit`; `yarn check` (in `apps/frontend`); `TURBO_ENV_MODE=loose yarn lint:check`; the E2E full run at phase close (204-04) |
| **Estimated runtime** | quick vitest ~20-40 s; one-project E2E (`client-error-reporting`) ~5-8 min including `data-setup-base` and `auth-setup`; full E2E ~45 min on this host (`E2E_SLOW_HOST=1`, 3 workers) |
| **Before every E2E run** | inside the lock, `supabase_migrations.schema_migrations` must hold exactly the tree's migrations; otherwise `yarn db:reset` then `openvaa-stack-up` (wave B shares one stack) |
| **Baseline** | the last full run on record at execution time; today `tests/e2e-runs/196-full`, 773/773 at `94df882d2` (760 titles) |

---

## Sampling Rate

- **After every task commit:** the quick vitest command.
- **After plan 204-01:** `yarn check`, `yarn lint:check`; no E2E (no project drives the plan's changes; derivation recorded, delta 0).
- **After plan 204-02 (droppable):** `yarn check`, `yarn lint:check`; no E2E (the leg is inert under the wrapper's `ANALYTICS_PROVIDER=log`); covering run deferred to 204-04 (D14).
- **After plan 204-03:** `yarn test:unit`, `yarn check`, `yarn lint:check`; the one-project runs `204-03-red` (before the hooks are wired) and `204-03-green` (after); covering run deferred to 204-04 (D14).
- **Before `/gsd:verify-work`:** 204-04's full run green and reconciled against the last full run on record with `client-error-reporting` +5 and every other project +0 (plus named sibling deltas), after the D14 premise check. It is also the covering targeted run of 204-02 and 204-03.
- **Max feedback latency:** ~40 s for unit tasks.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 204-01-01 | 01 | 1 | OPS-03 (SC2) | T-204-01 | Closed vocabulary: engine-class messages redacted, other messages withheld, path-only frames (no spaced function names), route id allowlist, strict wire parse; red on stubs | vitest | `cd apps/frontend && yarn vitest run src/lib/clientErrors/scrub.test.ts` | ❌ W0 | ✅ green · `204-01-SUMMARY.md` |
| 204-01-02 | 01 | 1 | OPS-03 (SC3) | T-204-03 | 4 KiB streamed cap; token bucket refuses past capacity, counts drops, refills by clock only | vitest | `cd apps/frontend && yarn vitest run src/lib/server/http/readCappedBody.test.ts src/lib/server/clientErrors/rateLimit.test.ts src/lib/server/analytics/relay.test.ts` | ❌ W0 | ✅ green · `204-01-SUMMARY.md` |
| 204-01-03 | 01 | 1 | OPS-03 (SC1 server half, SC2, SC3) | T-204-01..06 | One JSON line with build and route; PII cases (mutant seen failing); 403/415/413/400 write nothing; 61st → 429, drop-count line, through the handler and through the process runtime (runtime red without a limiter); endpoint reads only `request`/`url` (mutant seen failing); guard covers seven roots, docblock current | vitest + typecheck + lint | `cd apps/frontend && yarn vitest run src/lib/clientErrors src/lib/server/clientErrors src/lib/server/http src/routes/api/client-error src/routes/api/usage src/lib/server/analytics && yarn check` then `TURBO_ENV_MODE=loose yarn lint:check` | ❌ W0 | ✅ green · `204-01-SUMMARY.md` |
| 204-02-01 | 02 | 2 | OPS-03 | T-204-15, T-204-17 | `$exception` event with a closed key set from the scrubbed record; fresh random id, no visit id, no person profile, no geo; posthog-only enqueue; red on stubs | vitest | `cd apps/frontend && yarn vitest run src/lib/server/clientErrors/toExceptionEvent.test.ts src/lib/server/analytics` | ❌ W0 | ✅ green · `204-02-SUMMARY.md` |
| 204-02-02 | 02 | 2 | OPS-03 | T-204-16 | Forward only accepted reports, never with `Sec-GPC` (mutant seen failing), never a null-app record or the drop-count line; a throwing forward keeps 204 | vitest + typecheck + lint | `cd apps/frontend && yarn vitest run src/lib/clientErrors src/lib/server/clientErrors src/lib/server/http src/routes/api/client-error src/routes/api/usage src/lib/server/analytics && yarn check` then `TURBO_ENV_MODE=loose yarn lint:check` | ❌ W0 | ✅ green · `204-02-SUMMARY.md` |
| 204-03-01 | 03 | 2 | OPS-03 (SC1, SC2) | T-204-07..09 | Reporter sends only the vocabulary, keepalive + omit, filters, cap and dedupe, never throws; frames read only after the message (multi-line PII case); red on stubs | vitest | `cd apps/frontend && yarn vitest run src/lib/clientErrors` | ❌ W0 | ✅ green · `204-03-SUMMARY.md`, `evidence/204-03-e2e.md` |
| 204-03-02 | 03 | 2 | OPS-03 | T-204-03 | Relay uses the shared reader; relay tests unchanged and green | vitest | `cd apps/frontend && yarn vitest run src/lib/server/analytics src/lib/server/http src/routes/api/usage` | ✅ | ✅ green · `204-03-SUMMARY.md`, `evidence/204-03-e2e.md` |
| 204-03-03 | 03 | 2 | OPS-03 (SC1, SC2) | T-204-10 | Wrapper passes `E2E_DEVSERVER_LOG`; project lists 5 tests; hydration wait with `testMax` before each throw; build compared with `/api/health`; red run on the unwired tree | E2E (red) | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up && <migration check> && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/204-03-red --no-db-reset --no-watch --project client-error-reporting'` | ❌ W0 | ✅ green · `204-03-SUMMARY.md`, `evidence/204-03-e2e.md`; `tests/e2e-runs/waveB-final-full` 872/872; red `waveB-204-03-red` 5/5 failed with the hooks unwired; green `waveB-204-03-green` 5/5 |
| 204-03-04 | 03 | 2 | OPS-03 (SC1) | T-204-11 | `init` installs, `handleError` reports ≥ 500 and returns the status string; unit red then green; one-project green | vitest + E2E | `cd apps/frontend && yarn vitest run src/hooks.client.test.ts && yarn test:unit`; `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up && <migration check> && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/204-03-green --no-db-reset --no-watch --project client-error-reporting'` | ❌ W0 | ✅ green · `204-03-SUMMARY.md`, `evidence/204-03-e2e.md`; `tests/e2e-runs/waveB-final-full` 872/872 |
| 204-04-01 | 04 | 3 | OPS-03 (SC3 consent) | T-204-14 | Docs: fields, never-recorded list, limits, consent position, residual risk (Firefox `URL` example), PostHog subsection when 204-02 ran, Logs Insights query; README row; CLAUDE.md sentence | grep + prettier | see 204-04 Task 1 `<automated>` | ✅ | ✅ green · `evidence/204-04-full-run.md` |
| 204-04-02 | 04 | 3 | OPS-03 | T-204-12, T-204-13 | D14 premise check; phase-close full run green and reconciled; log scan with probe windows; todo closed | E2E full | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up && <migration check> && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/204-full --no-db-reset --no-watch'` | ✅ | ✅ green · `evidence/204-04-full-run.md`; `tests/e2e-runs/waveB-final-full` 872/872; log scan: 7 probe lines, 0 findings, 0 dropped; todo closed |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [x] (204-01-01) `apps/frontend/src/lib/clientErrors/scrub.test.ts`, red on stubs
- [x] (204-01-02) `apps/frontend/src/lib/server/http/readCappedBody.test.ts`, `apps/frontend/src/lib/server/clientErrors/rateLimit.test.ts`, red on stubs
- [x] (204-01-03) `apps/frontend/src/lib/server/clientErrors/handler.test.ts`, `apps/frontend/src/routes/api/client-error/server.test.ts`, `apps/frontend/src/lib/server/clientErrors/runtime.test.ts`, red on stubs, plus two mutant runs
- [x] (204-02-01) `apps/frontend/src/lib/server/clientErrors/toExceptionEvent.test.ts`, `apps/frontend/src/lib/server/analytics/runtime.test.ts`, red on stubs
- [x] (204-03-01) `apps/frontend/src/lib/clientErrors/reporter.test.ts`, red on stubs
- [x] (204-03-03) `tests/tests/specs/ops/client-error-reporting.spec.ts`, red run `204-03-red`
- [x] (204-03-04) `apps/frontend/src/hooks.client.test.ts`, red on the export-less hooks file

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| A client error is seen in the hosted CloudWatch log group | OPS-03 | Needs the staging deployment and the operator's AWS session | Phase 210 attended session: open a staging page, run `setTimeout(() => { throw new TypeError('probe staging') })` in the browser console, then the docs' Logs Insights query on the service's log group; record the line |
| A client error reaches PostHog as an `$exception` event (when the deployment runs `ANALYTICS_PROVIDER=posthog`) | OPS-03 (204-02) | Needs a hosted PostHog project; the wrapper runs `ANALYTICS_PROVIDER=log` | Phase 210 attended session, only if staging forwards to PostHog: the same console probe, then PostHog's error tracking (or the events list filtered to `$exception`); record that the event has no person profile and a random distinct id, and whether PostHog read `$exception_list` as an exception. If it did not, the mapper is corrected in a follow-up |
| Per-address rate limiting at the edge | OPS-03 (SC3, beyond the endpoint) | Terraform change and apply | Phase 210 operator decision: extend the WAF scope pattern in `infra/modules/frontend-service/waf.tf` to `/api/client-error`, or record that the endpoint's bucket suffices |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 300s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** approved 2026-12-02

**Sign-off (2026-12-02):** every row green with its evidence, on the merged wave B tree's full run `tests/e2e-runs/waveB-final-full` 872/872 (exit 0, 0 failed, 0 did not run, no void marker), reconciled against `tests/e2e-runs/196-full` (773) with the summed wave B deltas (see the phase-close evidence file).
