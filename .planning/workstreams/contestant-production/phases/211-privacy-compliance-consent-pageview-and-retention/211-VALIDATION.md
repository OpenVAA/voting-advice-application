---
phase: 211
slug: privacy-compliance-consent-pageview-and-retention
status: draft
nyquist_compliant: false
wave_0_complete: false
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
| **E2E (targeted)** | `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<name> --no-db-reset --no-watch --project <p>` (standalone analytics projects need `PLAYWRIGHT_ANALYTICS_STANDALONE=1`, see `tests/playwright.config.ts`) |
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
| PRIV-03 | Contestant opt-in is unticked and independent of accepting the terms | unit + E2E | `TermsOfUseGate.svelte.test.ts`; `contestant-terms-gate-phone`, `contestant-a11y-scan`, contestant terms tracking | rewrite |
| PRIV-04 | The Admin App keeps its own key; a voter grant sends no admin events | unit + E2E | `sendPolicy.test.ts`; `analytics-privacy.spec.ts`, `admin-account-flows` | ❌ W0 |
| PRIV-05 | While the voter app is closed: no prompt, no events, no count | unit + E2E | `voterAppOpen.test.ts`, `sendPolicy.test.ts`; `perm-closed-project` or `perm-access-disable` | ❌ W0 |
| PRIV-06 | Prompt parts for each live configuration, in 7 locales, with no anonymity claim; agree and refuse equally prominent | unit | `notice.test.ts`, `notice.locales.test.ts`, `DataConsent.svelte.test.ts` | ❌ W0 |
| PRIV-07 | Privacy link on every page; Admin privacy route; withdrawal in one step | unit + E2E | the nav tests, `pageviewRoutes.test.ts`, `routeConsistency.test.ts`; `a11y-smoke`, `admin-account-flows`, `contestant-entry-scan` | partial |
| PRIV-08 | Retention setting is resolved and shown; rate-limit addresses expire | unit + pgTAP | `config.test.ts`, `taskEnvironment.test.ts`, `environmentReference.test.ts`; new `tests/database/60-feedback-rate-limit-expiry.test.sql` | ❌ W0 |
| PRIV-09 | Operator paperwork | manual | `211-OPERATOR-CHECKLIST.md` | ❌ |

## Wave 0 Requirements

- [ ] `apps/frontend/src/lib/server/analytics/{serverPageview,pageviewWindow,voterAppOpen}.test.ts`
- [ ] `apps/frontend/src/lib/analytics/notice/{notice,notice.locales}.test.ts`
- [ ] `apps/supabase/supabase/tests/database/60-feedback-rate-limit-expiry.test.sql`
- [ ] Admin privacy page and its AdminNav component test

## Manual-Only Verifications

| Behaviour | Req | Why manual | Instructions |
|-----------|-----|-----------|--------------|
| DPA, PostHog retention, DPIA, transfer record, access-log check, legal sign-off | PRIV-09 | Paperwork and hosted settings | Follow `211-OPERATOR-CHECKLIST.md` |

## Validation Sign-Off

- [ ] All tasks have an `<automated>` verify step or a Wave 0 dependency
- [ ] Sampling continuity: no three consecutive tasks without an automated verify step
- [ ] Wave 0 covers every missing reference
- [ ] No watch-mode flags
- [ ] `nyquist_compliant: true` set in the frontmatter

**Approval:** pending
