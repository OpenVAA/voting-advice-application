---
phase: 204
slug: client-error-reporting
status: draft
nyquist_compliant: true
wave_0_complete: false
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
| **Full suite command** | `yarn test:unit`; `yarn check` (in `apps/frontend`); `TURBO_ENV_MODE=loose yarn lint:check`; the E2E full run at phase close (204-03) |
| **Estimated runtime** | quick vitest ~20-40 s; one-project E2E (`client-error-reporting`) ~3-5 min including `data-setup-base` and `auth-setup`; full E2E ~42 min on this host (`E2E_SLOW_HOST=1`) |

---

## Sampling Rate

- **After every task commit:** the quick vitest command.
- **After plan 204-01:** `yarn check`, `yarn lint:check`; no E2E (no project drives the plan's changes; derivation recorded, delta 0).
- **After plan 204-02:** `yarn test:unit`, `yarn check`, `yarn lint:check`; the one-project runs `204-02-red` (before the hooks are wired) and `204-02-green` (after).
- **Before `/gsd:verify-work`:** 204-03's full run green and reconciled against the last full run on record with `client-error-reporting` +5 and every other project +0 (plus named sibling deltas). It is also 204-02's covering targeted run (RESEARCH D14).
- **Max feedback latency:** ~40 s for unit tasks.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 204-01-01 | 01 | 1 | OPS-03 (SC2) | T-204-01 | Closed vocabulary: engine-class messages redacted, other messages withheld, path-only frames, route id allowlist, strict wire parse; red on stubs | vitest | `cd apps/frontend && yarn vitest run src/lib/clientErrors/scrub.test.ts` | ❌ W0 | ⬜ pending |
| 204-01-02 | 01 | 1 | OPS-03 (SC3) | T-204-03 | 4 KiB streamed cap; token bucket refuses past capacity, counts drops, refills by clock only | vitest | `cd apps/frontend && yarn vitest run src/lib/server/http/readCappedBody.test.ts src/lib/server/clientErrors/rateLimit.test.ts src/lib/server/analytics/relay.test.ts` | ❌ W0 | ⬜ pending |
| 204-01-03 | 01 | 1 | OPS-03 (SC1 server half, SC2, SC3) | T-204-01..06 | One JSON line with build and route; PII cases (mutant seen failing); 403/415/413/400 write nothing; 61st → 429, drop-count line; endpoint reads only `request`/`url` (mutant seen failing); guard covers new roots | vitest + typecheck + lint | `cd apps/frontend && yarn vitest run src/lib/clientErrors src/lib/server/clientErrors src/lib/server/http src/routes/api/client-error src/routes/api/usage src/lib/server/analytics && yarn check` then `TURBO_ENV_MODE=loose yarn lint:check` | ❌ W0 | ⬜ pending |
| 204-02-01 | 02 | 2 | OPS-03 (SC1, SC2) | T-204-07..09 | Reporter sends only the vocabulary, keepalive + omit, filters, cap and dedupe, never throws; red on stubs | vitest | `cd apps/frontend && yarn vitest run src/lib/clientErrors` | ❌ W0 | ⬜ pending |
| 204-02-02 | 02 | 2 | OPS-03 | T-204-03 | Relay uses the shared reader; relay tests unchanged and green | vitest | `cd apps/frontend && yarn vitest run src/lib/server/analytics src/lib/server/http src/routes/api/usage` | ✅ | ⬜ pending |
| 204-02-03 | 02 | 2 | OPS-03 (SC1, SC2) | T-204-10 | Wrapper passes `E2E_DEVSERVER_LOG`; project lists 5 tests; red run on the unwired tree | E2E (red) | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/204-02-red --no-db-reset --no-watch --project client-error-reporting'` | ❌ W0 | ⬜ pending |
| 204-02-04 | 02 | 2 | OPS-03 (SC1) | T-204-11 | `init` installs, `handleError` reports ≥ 500 and returns the status string; unit red then green; one-project green | vitest + E2E | `cd apps/frontend && yarn vitest run src/hooks.client.test.ts && yarn test:unit`; `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/204-02-green --no-db-reset --no-watch --project client-error-reporting'` | ❌ W0 | ⬜ pending |
| 204-03-01 | 03 | 3 | OPS-03 (SC3 consent) | T-204-14 | Docs: fields, never-recorded list, limits, consent position, residual risk, Logs Insights query; README row | grep + prettier | see 204-03 Task 1 `<automated>` | ✅ | ⬜ pending |
| 204-03-02 | 03 | 3 | OPS-03 | T-204-12, T-204-13 | Phase-close full run green and reconciled; log scan; todo closed | E2E full | `flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/204-full --no-db-reset --no-watch'` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] (204-01-01) `apps/frontend/src/lib/clientErrors/scrub.test.ts`, red on stubs
- [ ] (204-01-02) `apps/frontend/src/lib/server/http/readCappedBody.test.ts`, `apps/frontend/src/lib/server/clientErrors/rateLimit.test.ts`, red on stubs
- [ ] (204-01-03) `apps/frontend/src/lib/server/clientErrors/handler.test.ts`, `apps/frontend/src/routes/api/client-error/server.test.ts`, red on stubs, plus two mutant runs
- [ ] (204-02-01) `apps/frontend/src/lib/clientErrors/reporter.test.ts`, red on stubs
- [ ] (204-02-03) `tests/tests/specs/ops/client-error-reporting.spec.ts`, red run `204-02-red`
- [ ] (204-02-04) `apps/frontend/src/hooks.client.test.ts`, red on the export-less hooks file

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| A client error is seen in the hosted CloudWatch log group | OPS-03 | Needs the staging deployment and the operator's AWS session | Phase 210 attended session: open a staging page, run `setTimeout(() => { throw new TypeError('probe staging') })` in the browser console, then the docs' Logs Insights query on the service's log group; record the line |
| Per-address rate limiting at the edge | OPS-03 (SC3, beyond the endpoint) | Terraform change and apply | Phase 210 operator decision: extend the WAF scope pattern in `infra/modules/frontend-service/waf.tf` to `/api/client-error`, or record that the endpoint's bucket suffices |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 300s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending (execution)
