---
phase: 223
slug: front-pages-and-sharing
status: draft
nyquist_compliant: true
wave_0_complete: true
created: 2026-12-18
---

# Phase 223 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution.

---

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | Vitest (app-shared and dev-seed: node; frontend: jsdom), pgTAP, Playwright 1.63 |
| **Config file** | `apps/frontend/vitest.config.ts`, package vitest defaults, `apps/supabase/supabase/tests/database/`, `tests/playwright.config.ts` |
| **Quick run command** | `yarn workspace <workspace> vitest run <path>` for the task's test file |
| **Full suite command** | `yarn test:unit`; `yarn workspace @openvaa/supabase test:db`; E2E full run `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/223-full --no-db-reset --no-watch` (final plan only) |
| **Estimated runtime** | quick < 30 s; unit suite ~6 min; pgTAP ~2 min; full E2E ~45 min |

---

## Sampling Rate

- **After every task commit:** the task's vitest file(s) (`<automated>` in each task).
- **After every plan:** the touched workspace's `vitest run` and `yarn lint:check` scoped by the plan (full `yarn lint:check` where the plan adds catalogue keys or a migration).
- **E2E (operator ruling 2026-12-17):** no targeted E2E runs inside plans; new E2E tests are written in plans 12 and 13 (a red/green single-project run only if the executor is very unsure), and plan 15 makes the one full run, judged against 222-full-6 (1111) plus the summed per-plan deltas.
- **Before `/gsd:verify-work`:** full run green, CI evidence green.
- **Max feedback latency:** 60 s for task-level checks.

---

## Per-Task Verification Map

| Task ID | Plan | Wave | Requirement | Threat Ref | Secure Behavior | Test Type | Automated Command | File Exists | Status |
|---------|------|------|-------------|------------|-----------------|-----------|-------------------|-------------|--------|
| 223-01-01 | 01 | 1 | FRONT-03/04, BAR-05 | T-223-01 | `href` http(s) only; unknown keys refused at every level | unit | `yarn workspace @openvaa/app-shared vitest run src/data/schemas/storedCustomization.schema.test.ts` | ✅ extend | ⬜ pending |
| 223-01-02 | 01 | 1 | FRONT-02, BAR-05 | — | N/A | unit | `yarn workspace @openvaa/app-shared vitest run src/data/schemas/storedSettings.schema.test.ts src/settings` | ✅ extend | ⬜ pending |
| 223-02-01 | 02 | 1 | FRONT-04 | T-223-02 | Only image members leave the database | pgTAP | `yarn workspace @openvaa/supabase test:db` | ✅ extend (38) | ⬜ pending |
| 223-03-01 | 03 | 2 | FRONT-03/04, BAR-05 | — | N/A | unit | `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase` | ✅ extend | ⬜ pending |
| 223-04-01 | 04 | 2 | FRONT-03/04 | — | N/A | unit | `yarn workspace @openvaa/dev-seed vitest run tests/brandingAssets.test.ts` | ✅ extend | ⬜ pending |
| 223-05-01 | 05 | 3 | FRONT-01/02 | — | N/A | unit + mount | `yarn workspace @openvaa/frontend vitest run src/lib/routes/introContinueRoute.test.ts src/lib/dynamic-components/introSteps` | ❌ created in task | ⬜ pending |
| 223-06-01 | 06 | 4 | FRONT-03 | T-223-03 | `rel="noopener noreferrer"`, alt as text | mount + axe | `yarn workspace @openvaa/frontend vitest run src/lib/dynamic-components/partnerLogos` | ❌ created in task | ⬜ pending |
| 223-07-01 | 07 | 3 | FRONT-04 | — | N/A | mount | `yarn workspace @openvaa/frontend vitest run src/routes/admin/login` | ✅ extend | ⬜ pending |
| 223-08-01 | 08 | 2 | FRONT-03/04, BAR-05 | T-223-04 | Gate before form read; file types by magic bytes; WebP refused for shareImage | unit | `yarn workspace @openvaa/frontend vitest run src/lib/server/branding src/lib/admin/branding` | ✅ extend | ⬜ pending |
| 223-09-01 | 09 | 5 | BAR-05 | — | No voter state in og:url | unit + mount | `yarn workspace @openvaa/frontend vitest run src/lib/utils/shareImage.test.ts src/lib/dynamic-components/openGraph` | ❌ created in task | ⬜ pending |
| 223-10-01 | 10 | 6 | BAR-05 | T-223-05 | Shares the bare front page; no third-party endpoint | mount | `yarn workspace @openvaa/frontend vitest run src/lib/dynamic-components/topBarActions` | ✅ extend | ⬜ pending |
| 223-11-01 | 11 | 7 | FRONT-03/04, BAR-05 | — | N/A | mount + axe | `yarn workspace @openvaa/frontend vitest run src/lib/admin/branding "src/routes/admin/(protected)/branding"` | ✅ extend | ⬜ pending |
| 223-12-01 | 12 | 7 | all | — | N/A | e2e (written; run in 15) | `yarn test:e2e --list --project perm-front-page` | ❌ created in task | ⬜ pending |
| 223-13-01 | 13 | 8 | FRONT-03/04, BAR-05 | — | Non-holders still refused | e2e (written; run in 15) | `yarn test:e2e --list --project perm-branding-editor --project perm-closed-project` | ✅ extend | ⬜ pending |
| 223-14-01 | 14 | 8 | all | — | N/A | docs | `yarn workspace @openvaa/docs generate:docs && yarn workspace @openvaa/docs validate:links` | ✅ extend | ⬜ pending |
| 223-15-01 | 15 | 9 | all | — | N/A | gates | `yarn build && yarn lint:check && yarn test:unit && yarn workspace @openvaa/supabase test:db` | ✅ | ⬜ pending |
| 223-15-02 | 15 | 9 | all | — | N/A | e2e full | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/223-full --no-db-reset --no-watch` | ✅ | ⬜ pending |

*Status: ⬜ pending · ✅ green · ❌ red · ⚠️ flaky*

---

## Wave 0 Requirements

Existing infrastructure covers all phase requirements; every new test file is created red-first by the task that adds its code.

---

## Manual-Only Verifications

| Behavior | Requirement | Why Manual | Test Instructions |
|----------|-------------|------------|-------------------|
| A link pasted into a real messenger (WhatsApp, Slack, Facebook debugger) shows the project's preview | BAR-05 | Crawlers reach only a public deployment | After the next staging deploy, paste the staging front-page URL into the Facebook Sharing Debugger and Slack; record the result in 223-VERIFICATION.md |
| Native share sheet on iOS/Android | BAR-05 | Headless browsers have no share sheet | On a phone, press the share icon on a voter page; the sheet opens with the front-page URL |

---

## Validation Sign-Off

- [x] All tasks have `<automated>` verify or Wave 0 dependencies
- [x] Sampling continuity: no 3 consecutive tasks without automated verify
- [x] Wave 0 covers all MISSING references
- [x] No watch-mode flags
- [x] Feedback latency < 60 s
- [x] `nyquist_compliant: true` set in frontmatter

**Approval:** pending
