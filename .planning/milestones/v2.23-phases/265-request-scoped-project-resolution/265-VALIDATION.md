---
phase: 265
slug: request-scoped-project-resolution
status: draft
nyquist_compliant: false
wave_0_complete: false
created: 2026-12-15
---

# Phase 265 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Source: `265-RESEARCH.md` § Validation Architecture.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (frontend `apps/frontend/vitest.config.ts`; root scripts `scripts/vitest.config.ts`; infra `infra/vitest.config.ts`); Playwright E2E through `tests/scripts/e2e-run.sh` |
| **Config file** | as above; `tests/playwright.config.ts` |
| **Quick run command** | `cd apps/frontend && yarn vitest run src/lib/server/project src/lib/api src/lib/routes/hostRoutes.test.ts` |
| **Full suite command** | `yarn test:unit` and `yarn lint:check` (the latter runs the new `assert:project-id-reads` guard) |
| **Estimated runtime** | quick ~60 s; `yarn test:unit` ~10 min; full E2E ~42 min on this host |

---

## Sampling Rate

- **After every task commit:** the quick vitest command for the touched directory; `yarn typecheck` after any `AdapterSource` change.
- **After every plan:** `yarn test:unit`, `yarn lint:check`, `yarn format:check`, and the plan's targeted E2E runs (one `--project` per run).
- **Phase gate:** full E2E run `tests/e2e-runs/265-full` green against `restack-mt-full` (1125/1125) with the summed deltas (expected 0), plus `265-full-consent-free` 7/7.
- **Max feedback latency:** 120 s for unit sampling.

---

## Per-Task Verification Map

| Requirement | Behavior | Test Type | Automated Command | File Exists | Status |
|-------------|----------|-----------|-------------------|-------------|--------|
| RES-01 | `single` resolves the pinned project; nothing new set = unchanged | unit + E2E | `vitest run src/lib/server/project/projectResolutionHandle.test.ts`; whole-suite targeted run | ❌ W0 | ⬜ pending |
| RES-01 | `host`: verified host → project; unknown, unverified or archived → 404 | unit + live integration | `vitest run …/projectResolutionHandle.test.ts …/projectForHost.integration.test.ts` | ❌ W0 | ⬜ pending |
| RES-01 | central host serves admin only; tenant host no admin | unit | `vitest run src/lib/routes/hostRoutes.test.ts` | ❌ W0 | ⬜ pending |
| RES-02 | every adapter carries the request's project; no environment fallback | unit + typecheck | `vitest run src/lib/api`; `yarn typecheck` | partial | ⬜ pending |
| RES-02 | guard fails on a planted `PUBLIC_PROJECT_ID` read | gate spec | `yarn assert:project-id-reads`; `vitest run --config scripts/vitest.config.ts scripts/tests/projectIdReadsGate.test.ts` | ❌ W0 | ⬜ pending |
| RES-03 | start-up rules per mode | unit | `vitest run src/lib/server/startup/requiredEnv.test.ts` | ✅ extend | ⬜ pending |
| RES-03 | task environment from `tenant_zone` | infra vitest (+ `terraform test` in CI) | `yarn test:unit:infra` | ✅ extend | ⬜ pending |
| RES-04 | host memo, default-locale handle, admin jobs, analytics memo keyed; unkeyed control red | unit | `vitest run …/hostProjectMemo.test.ts src/lib/server/i18n/projectDefaultLocale.test.ts src/lib/server/admin/features src/lib/server/analytics/projectAnalytics.test.ts` | partial | ⬜ pending |
| RES-06 | named admin project admitted only with a grant; disabled-check control red | unit | `vitest run …/projectResolutionHandle.test.ts src/routes/layout.server.test.ts` | partial | ⬜ pending |
| all | full `single`-mode suite green | E2E | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/265-full --no-db-reset --no-watch` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

- [ ] `apps/frontend/src/lib/server/project/{resolution,hostProjectMemo,projectResolutionHandle}.test.ts`
- [ ] `apps/frontend/src/lib/routes/hostRoutes.test.ts`
- [ ] `projectForHost.integration.test.ts` (needs the local stack)
- [ ] `scripts/tests/projectIdReadsGate.test.ts` and its fixture
- [ ] the admin job-feature interleave test

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| `terraform test` of the task-environment derivation | RES-03 | Terraform is not installed in this environment | Runs in CI; record the CI result |

---

## Validation Sign-Off

- [ ] All tasks have `<automated>` verify or Wave 0 dependencies
- [ ] Sampling continuity: no 3 consecutive tasks without automated verify
- [ ] Wave 0 covers all MISSING references
- [ ] No watch-mode flags
- [ ] Feedback latency < 120 s
- [ ] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
