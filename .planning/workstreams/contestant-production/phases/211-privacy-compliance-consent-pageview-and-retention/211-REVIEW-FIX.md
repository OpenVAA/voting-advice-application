---
phase: 211-privacy-compliance-consent-pageview-and-retention
fixed_at: 2026-11-30T23:59:00Z
review_path: .planning/workstreams/contestant-production/phases/211-privacy-compliance-consent-pageview-and-retention/211-REVIEW.md
iteration: 1
findings_in_scope: 8
fixed: 8
skipped: 0
status: all_fixed
---

# Phase 211: Code Review Fix Report

**Fixed at:** 2026-11-30
**Source review:** `211-REVIEW.md`
**Iteration:** 1

**Scope:** the critical finding, the four warnings, and the info items IN-01, IN-02 and IN-05 the operator named. IN-03, IN-04 and IN-06 were left open by instruction.

**Summary:**

- Findings in scope: 8
- Fixed: 8
- Skipped: 0

Every fix has a test that was red before it and green after it. The fixes were made on `feat/privacy-compliance` itself, not in a separate worktree: the E2E preflight requires the dev server to serve this checkout.

## Fixed Issues

### CR-01: The consent popup records the choice for the app of the current route

**Files modified:** `appContext.svelte.ts`, `appContext.type.ts`, `tracking/sendPolicy.ts` (`consentKeyOfApp`), `DataConsent.svelte`, `DataConsent.type.ts`, `popup/DataConsentPopup.svelte`, their unit tests, the voter and Admin privacy page tests, `tests/tests/specs/voter/analytics-privacy.spec.ts`, the generated docs of both components
**Commit:** `6863584f4`
**Applied fix:** `setDataConsent(consent, app?)` and a new `DataConsent` `app` prop take the app explicitly; the popup passes its own `app`. A route effect in the popup opens it only while the route is in `app`, and closes it without recording anything when a navigation leaves that app or when it mounts outside it, so the queue moves on and the app's own layout asks again on return.
**Tests:** popup cases (navigation out closes and records nothing; mount outside never opens; the choice is recorded as the popup's app; a later Escape adds nothing), `DataConsent` and `appContext` cases, and the E2E case `a client navigation to the voter app while the prompt is open closes it and records no choice` (red: `tests/e2e-runs/211-fix-red-cr01-analytics-default-standalone`, the one failure was "the Admin App's prompt stayed open on a voter app page").

### WR-01: The Contestant and Admin notices hide that their events are linked by the visit id

**Files modified:** `analytics/notice/buildNotice.ts`, `notice.test.ts`
**Commit:** `deb64e080`
**Applied fix:** every app's prompt and privacy-page events section states the linking: `privacy.notice.linking.withinVisit` in `memory` mode, `privacy.notice.linking.none` in `none` mode. Both sentences were already app-neutral and present in all seven locales, so no key was needed. The free-mode answer sentence and the survey sentence stay voter-only.

### WR-02: The relay does not enforce "a closed voter app sends no events"

**Files modified:** `server/analytics/relay.ts`, `runtime.ts`, `relay.test.ts`, analytics docs
**Commit:** `e5ca1e4cb`
**Applied fix:** `RelayDeps.voterAppOpen` (required). The runtime builds one cached, fail-closed `createVoterAppOpen` instance and gives it to both the pageview handle and the relay. A batch of a voter route is dropped with 204 while it answers closed; Contestant and Admin batches never trigger the lookup.

### WR-03: A feedback rate-limit address is kept without bound

**Files modified:** `migrations/00007_feedback_rate_limit_purge_job.sql` (new), `migrations.manifest.json`, `schema/107-feedback.sql`, `schema/301-auth-functions.sql`, `tests/database/60-feedback-rate-limit-expiry.test.sql`, analytics and deployment docs, `211-OPERATOR-CHECKLIST.md`
**Commit:** `603a229da` (`[db]`)
**Applied fix:** `pg_cron` is preloaded and available in the local CLI image (checked `shared_preload_libraries` and `pg_available_extensions`; `CREATE EXTENSION pg_cron` and `cron.schedule` succeed as the non-superuser `postgres`), and hosted Supabase offers it. The migration enables it, adds `private.purge_expired_feedback_rate_limits()` (SECURITY INVOKER, `search_path = ''`, owner-only EXECUTE, `FOR UPDATE SKIP LOCKED`) and schedules `purge-expired-feedback-rate-limits` every five minutes. Worst-case lifetime of an address: about ten minutes after the start of its last window, stated in the docs and the checklist with the hosted check.
**Verification:** pgTAP 60 grew from 6 to 11 assertions (job present, purge reports and deletes every expired row, keeps a live one, anon refused); red with the job and function dropped, then the migration re-applied. `supabase test db` 66 files, 3030 tests green. `yarn check:schema-equivalence` EQUAL. `yarn db:lint:sql` 0 errors (3 pre-existing FK-index warnings). `yarn db:types` after a fresh reset: no change.

### WR-04: Prefetch exclusion relies on `Sec-Purpose` alone

**Files modified:** `server/analytics/serverPageview.ts`, `serverPageview.test.ts`
**Commit:** `c228540d5`
**Applied fix:** `factsOf` reads `purpose`, `x-purpose` and `x-moz`; `pageviewKeyOf` counts no request that carries any of the four speculative-load headers.

### IN-01: The privacy text says "every page load is counted"

**Files modified:** `messages/*/privacy.json` (seven locales), `notice.locales.test.ts`
**Commit:** `fa4460521`
**Applied fix:** `privacy.notice.pageview.counted` (both plural variants) now says that each time a page is loaded into the browser the load is counted, and that a move within the site without a new page load is not. The operator docs already stated the entry-only semantics.

### IN-02: In `free` mode the `view` event carries the visit id

**Files modified:** `analytics/events.schema.ts` (`isUnlinkedInFreeMode`), `contexts/app/tracking/batchBuilder.ts`, `sendPolicy.ts`, `server/analytics/relay.ts`, `buildNotice.ts`, `messages/*/privacy.json`, the generated translation-key type, unit tests, `tests/tests/specs/voter/voter-tracking-consent-free.spec.ts`, analytics docs
**Commit:** `f61ddb515`
**Applied fix:** the `view` follows the sensitive events' rule in `free` mode, in the browser and again in the relay; `SENSITIVE_EVENTS` keeps its meaning. The privacy page says so in `free`/`memory` with the new `privacy.notice.linking.freeViewsUnlinked` (seven locales, `NOTICE_KEYS`).
**Tests:** unit cases in five files and the rewritten free-mode E2E test (red: `tests/e2e-runs/211-fix-red-in02-analytics-consent-free`, "the view of /(voters) carries a visit id").

### IN-05: `DataConsentInfoButton` is unreachable

**Files modified:** `DataConsent.svelte`, `DataConsent.type.ts`, `dataConsent/index.ts`, `DataConsentInfoButton.svelte` and `.type.ts` (deleted), `messages/*/privacy.json`, the translation-key type, generated component docs
**Commit:** `6bfc7244c`
**Applied fix:** nothing referenced the component or the `'modal'` option. Both are removed, with `privacy.dataConsentInfoButton` in all seven locales; `description` defaults to `'none'`; docs regenerated with `yarn workspace @openvaa/docs generate:docs`.

## Left open

- **IN-03** (policy changes other than a consent change start no view), **IN-04** (pageview hour stamping and counts after release), **IN-06** (refusal sentence under the Contestant opt-in): left by instruction.
- The verification's note on `private.access_throttle` (the same next-request expiry as the old feedback limit) is outside this review's findings and unchanged; the operator checklist asks the question.

## Gates and E2E

Gates after the last code commit: `yarn build`, `yarn test:unit`, `yarn lint:check`, `yarn format:check` and frontend `check` all green.

Red runs (before the fix, one expected failure each):

| Project | Result | Run dir |
| --- | --- | --- |
| `analytics-default-standalone` | red as intended: 1 failed (the new CR-01 case), 34 passed | `tests/e2e-runs/211-fix-red-cr01-analytics-default-standalone` |
| `analytics-consent-free` | red as intended: 1 failed (the rewritten view test), 3 did not run (serial), 3 passed | `tests/e2e-runs/211-fix-red-in02-analytics-consent-free` |

Targeted green runs after the last code commit (`6bfc7244c`), one project per run, none void:

| Project | Result | Project tests (last full run) | Run dir |
| --- | --- | --- | --- |
| `analytics-default-standalone` (`PLAYWRIGHT_ANALYTICS_STANDALONE=1`) | green, 35/35 | 33 (`voter-prefs-tracking`: 32) | `tests/e2e-runs/211-fix-analytics-default-standalone` |
| `analytics-consent-free` (`… ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free`) | green, 7/7 | 5 (not in the full run) | `tests/e2e-runs/211-fix-analytics-consent-free` |
| `admin-account-flows` | green, 31/31 | 29 (29) | `tests/e2e-runs/211-fix-admin-account-flows` |
| `perm-access-disable` | green, 270/270 (with its chain) | 5 (5) | `tests/e2e-runs/211-fix-perm-access-disable` |
| `contestant-terms-gate-phone` | green, 6/6 | 2 (2) | `tests/e2e-runs/211-fix-contestant-terms-gate-phone` |
| `contestant-a11y-scan` | green, 45/45 | 35 (35) | `tests/e2e-runs/211-fix-contestant-a11y-scan` |

Test-count delta against the phase-end full run (762): +1, in `voter-prefs-tracking` (the same spec files as `analytics-default-standalone`), so the next full run should count 763. New title: `analytics-privacy.spec.ts` › the Admin App's own consent prompt › `a client navigation to the voter app while the prompt is open closes it and records no choice`. Renamed title, outside the full run: `voter-tracking-consent-free.spec.ts` › `no prompt is shown, and each view is sent with its duration and without the visit id` (was `… with its duration`).

---

_Fixed: 2026-11-30_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_
