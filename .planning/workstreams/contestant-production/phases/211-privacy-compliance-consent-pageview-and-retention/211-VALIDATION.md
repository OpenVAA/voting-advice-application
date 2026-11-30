---
phase: 211
slug: privacy-compliance-consent-pageview-and-retention
status: planned
nyquist_compliant: true
wave_0_complete: false
wave_0_covered_by_plans: true
created: 2026-11-30
---

# Phase 211 — Validation Strategy

> Per-phase validation contract for feedback sampling during execution. Derived from `211-RESEARCH.md` § Validation Architecture, adjusted for the operator's answers in `211-CONTEXT.md`: one research purpose and no voter consent migration.

## Test Infrastructure

| Property | Value |
|----------|-------|
| **Framework** | vitest (frontend), Playwright (E2E), pgTAP (Supabase CLI) |
| **Config file** | `apps/frontend/vitest.config.ts`, `tests/playwright.config.ts`, `apps/supabase/supabase/tests/database/` |
| **Quick run command** | `yarn workspace @openvaa/frontend test:unit src/lib/contexts/app/tracking src/lib/server/analytics src/lib/analytics` |
| **Full suite command** | `yarn test:unit`; for the database, `cd apps/supabase && npx supabase test db` with the stack up (`openvaa-stack-up`) |
| **E2E (targeted)** | `flock tests/e2e-runs/.stack.lock tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>` (standalone analytics projects need `PLAYWRIGHT_ANALYTICS_STANDALONE=1` before `flock`, see `tests/playwright.config.ts`) |
| **Stack lock** | every stack command (`openvaa-stack-up`, `yarn db:reset`, `npx supabase test db`, `yarn db:types`, `yarn db:lint:sql`, `yarn check:schema-equivalence`, the wrapper) runs under `flock tests/e2e-runs/.stack.lock`, so parallel plans of a wave (01/02/03, 04/05/06, 08/09) never share the stack mid-run; stated in every plan's <context> |
| **Estimated runtime** | quick ~30 s; unit ~3 min; one E2E project 2–10 min |

## Sampling Rate

- **After every task commit:** run the quick unit command for the touched directory, plus `yarn workspace @openvaa/frontend check`.
- **After every plan:** run `yarn test:unit`, `yarn lint:check` and `yarn build`, plus one targeted E2E run for each project the plan touches (CLAUDE.md ruling of 2026-11-09).
- **Phase gate:** one full E2E run, judged against the last full run with the summed deltas, after Phase 197 is green.
- **Max feedback latency:** 180 s for unit tests.

## Per-Requirement Verification Map

| Req | Behaviour | Type | Command / spec | Exists |
|-----|-----------|------|----------------|--------|
| PRIV-01 | Server pageview record: its fields, no duration, visit id, address or agent, the window-start time; GPC, prefetch, data, redirect and 404 requests are not counted | unit | `serverPageview.test.ts`, `pageviewWindow.test.ts`, `noAddressOrAgent.test.ts` | ❌ W0 / ✅ |
| PRIV-01 | Zero relay requests before the choice | E2E | `voter-pageview-only` (rewritten), `analytics-default-standalone` | rewrite |
| PRIV-02 | The duration-bearing `view` is sent only when consent is granted or the mode is free; no listeners run before consent | unit + E2E | `sendPolicy.test.ts`, `trackingService.svelte.test.ts`, `viewTracker.test.ts`, `layout.tracking.svelte.test.ts`; `voter-prefs-tracking`, `analytics-consent-free` | rewrite |
| PRIV-03 | Contestant opt-in is unticked and independent of accepting the terms; neither the terms nor the gate say acceptance allows usage data | unit + E2E | `TermsOfUseGate.svelte.test.ts`, `TermsOfUse.svelte.test.ts`; `contestant-terms-gate-phone`, `contestant-a11y-scan`, contestant terms tracking | rewrite |
| PRIV-04 | The Admin App keeps its own key; a voter grant sends no admin events; the open admin prompt passes axe | unit + E2E | `sendPolicy.test.ts`; `analytics-privacy.spec.ts` (incl. the admin-prompt axe scan), `admin-account-flows` | ❌ W0 |
| PRIV-05 | While the voter app is closed: no prompt, no events, no count | unit + E2E | `voterAppOpen.test.ts`, `sendPolicy.test.ts`; `perm-closed-project` or `perm-access-disable` | ❌ W0 |
| PRIV-06 | Prompt parts for each live configuration, in 7 locales, with no anonymity claim; agree and refuse equally prominent | unit | `notice.test.ts`, `notice.locales.test.ts`, `DataConsent.svelte.test.ts` | ❌ W0 |
| PRIV-07 | Privacy link on every page; Admin privacy route; withdrawal in one step | unit + E2E | the nav tests, `pageviewRoutes.test.ts`, `routeConsistency.test.ts`; `a11y-smoke`, `admin-account-flows`, `contestant-entry-scan` | partial |
| PRIV-08 | Retention setting is resolved and shown; rate-limit addresses expire | unit + pgTAP | `config.test.ts`, `taskEnvironment.test.ts`, `environmentReference.test.ts`; new `tests/database/60-feedback-rate-limit-expiry.test.sql` | ❌ W0 |
| PRIV-09 | Operator paperwork | manual | `211-OPERATOR-CHECKLIST.md` | ❌ |

## Per-Task Automated Verify Map

Every task's `<automated>` step, so sampling never goes three tasks without one. E2E wrapper calls in `<automated>` are the plan's green targeted runs themselves (no double run).

| Plan | Task | Automated verify |
|------|------|------------------|
| 01 | 1, 2 | config/startup unit tests + `check`; taskEnvironment/environmentReference tests |
| 02 | 1 | `yarn assert:migrations-frozen` |
| 02 | 2 | pgTAP under the stack lock (`flock ... sh -c 'cd apps/supabase && npx supabase test db'`) |
| 03 | 1, 2 | `src/lib/analytics` + trackingEvent type test; `src/lib/server/analytics` |
| 04 | 1, 2 | serverPageview/pageviewWindow/voterAppOpen/noAddressOrAgent tests; `src/lib/server` + `check` |
| 05 | 1, 2 | tracking/server/analytics units; contexts/routes units + `check` |
| 06 | 1, 2, 3 | notice.test.ts (576 configs); paraglide compile + notice.locales + translations + compiledMessages; `src/lib/i18n` |
| 07 | 1, 2 | `src/lib/contexts/app` + `check`; layout.tracking test |
| 07 | 3 | lint + `playwright --list` of the 5 specs + targeted `voter-pageview-only` and `analytics-default-standalone` |
| 08 | 1 | analytics/server/tracking units + `check` |
| 09 | 1, 2 | `src/lib/contexts/app` + `check`; dataConsent/contestant units + `yarn test:unit` |
| 09 | 3 | lint + `playwright --list` + targeted `analytics-default-standalone` and `perm-access-disable` |
| 10 | 1, 2 | dataConsent units + `check`; dataConsent and voter routes units + `check` |
| 10 | 3 | lint + label grep + `playwright --list` + targeted `analytics-default-standalone` and `a11y-smoke` |
| 11 | 1 | contestant, sendPolicy and contestant route units + `check` |
| 11 | 2 | contestant route units + lint + `playwright --list` + targeted `contestant-terms-gate-phone` |
| 12 | 1, 2 | pageviewRoutes/navigation/admin/routes units + `check`; dataConsent + admin route units + `check` |
| 12 | 3 | lint + `assert:a11y-scan-wiring` + `playwright --list` + targeted `admin-account-flows` and `analytics-default-standalone` (incl. the axe scan of the open admin prompt) |
| 13 | 1 | paraglide compile + `src/lib/i18n` + `check` |
| 13 | 2 | `generate:component-docs` idempotence + publishers' guide grep + checklist greps + environmentReference test |
| 13 | 3 | the full-suite wrapper run under the stack lock |

## Wave 0 Requirements

Each Wave 0 file is created test-first inside the plan that needs it (the plan's TDD task writes it red before implementation), so no separate Wave 0 plan exists; `wave_0_complete` turns true when those plans have run.


- [ ] `apps/frontend/src/lib/server/analytics/{serverPageview,pageviewWindow,voterAppOpen}.test.ts` — plan 04 Task 1
- [ ] `apps/frontend/src/lib/analytics/notice/{notice,notice.locales}.test.ts` — plan 06 Tasks 1-2
- [ ] `apps/supabase/supabase/tests/database/60-feedback-rate-limit-expiry.test.sql` — plan 02 Task 1
- [ ] Admin privacy page and its AdminNav component test — plan 12 Task 1

## Manual-Only Verifications

| Behaviour | Req | Why manual | Instructions |
|-----------|-----|-----------|--------------|
| DPA, PostHog retention, DPIA, transfer record, access-log check, legal sign-off | PRIV-09 | Paperwork and hosted settings | Follow `211-OPERATOR-CHECKLIST.md` |

## Validation Sign-Off

- [x] All tasks have an `<automated>` verify step or a Wave 0 dependency (see the per-task map)
- [x] Sampling continuity: no three consecutive tasks without an automated verify step
- [x] Wave 0 covers every missing reference (each mapped to its plan and task)
- [x] No watch-mode flags (every wrapper call has `--no-watch`; vitest runs without watch)
- [x] `nyquist_compliant: true` set in the frontmatter

**Approval:** planner sign-off after the plan check revision (2026-11-30); execution evidence pending
