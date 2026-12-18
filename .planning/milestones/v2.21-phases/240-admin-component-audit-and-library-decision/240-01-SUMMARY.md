---
phase: 240-admin-component-audit-and-library-decision
plan: 01
subsystem: admin-app navigation
tags: [admin, navigation, i18n, e2e]
requirements-completed: [KIT-05]
provides:
  - AdminNav jobs item labelled by adminApp.jobs.title in the admin's locale
  - no factor-analysis link in AdminNav or on the Admin front page
  - a `menu:` E2E test in admin-contestants (en and fi)
affects: [241, 245, v2.20 front page]
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte
    - apps/frontend/src/routes/admin/(protected)/+page.svelte
    - apps/frontend/src/lib/routes/routeConsistency.test.ts
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/adminApp.jobs.json
    - tests/tests/specs/admin/admin-contestants.spec.ts
key-decisions:
  - "The E2E proof lives in admin-contestants (depends only on data-setup-base), not admin-access (873 tests behind the perm chain)"
  - "Translations of 'Jobs Monitoring': fi Tehtävien seuranta, sv Jobbövervakning, da Jobovervågning, et Tööde jälgimine, fr Suivi des tâches, lb Iwwerwaachung vun den Aufgaben"
completed: 2026-12-12
---

# Phase 240 Plan 01: AdminNav fixes (KIT-05) Summary

**The admin menu's jobs item reads `adminApp.jobs.title` (now "Jobs Monitoring" in all seven locales, the same text as the jobs page heading), and neither the menu nor the Admin front page links to the missing factor-analysis page.**

## Task Commits

1. **Task 1: admin-menu E2E test, seen red** — `21c0f1978` `test(240-01): admin menu names the jobs page and offers no factor-analysis link`
2. **Task 2: localise the label, remove the links, go green** — `bc53df3f1` `fix(240-01): localise the admin jobs label and drop the factor-analysis links`

## Red run

`tests/e2e-runs/240-01-red-r2` (`--project admin-contestants --grep "menu: the admin menu"`, HEAD `c556a8684`, which contains `21c0f1978`): 1 failed, 2 passed (the base setup and teardown). Failure: `Error: the en menu's jobs item … getByRole('link', { name: 'Admin Control Panel', exact: true }) … Expected: 1 Received: 0` — the menu carried the literal "Jobs Monitoring", not the message.

`tests/e2e-runs/240-01-red` is not evidence: the wrapper exited 4 at its readiness poll because `.env` held the `.env.example` placeholders for `PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` (the environment's `openvaa-stack-up` fills only the older `*_ANON_KEY`/`*_SERVICE_ROLE_KEY` names). Both were filled from `supabase status -o env`; no Playwright test ran.

## Green targeted runs (HEAD `bc53df3f1`, after the last code commit)

| Run dir | Project | Project tests | All tests | Failed / flaky / did not run |
|---|---|---|---|---|
| `240-01-admin-contestants` | admin-contestants | 47 | 49 | 0 / 0 / 0 |
| `240-01-admin-nomination-review` | admin-nomination-review | 47 | 49 | 0 / 0 / 0 |
| `240-01-admin-account-flows` | admin-account-flows | 25 | 27 | 0 / 0 / 0 |
| `240-01-contestant-entry-phone` | contestant-entry-phone (+ contestant-entry-scan dependency 45) | 67 | 118 | 0 / 0 / 0 |
| `240-01-contestant-entity-selection` | contestant-entity-selection | 48 | 56 | 0 / 0 / 0 |
| `240-01-invitation-landing` | invitation-landing | 8 | 10 | 0 / 0 / 0 |

Each wrapper exited 0 with no VOID marker.

Projects that also pass through the Admin home but sit behind long dependency chains — `admin-access` (873 tests with its chain), `voter-prefs-tracking` (`analytics-privacy.spec.ts`, 854) and `perm-closed-project` (1028, i.e. the whole suite) — are covered by the phase's full run in 240-03, which runs after this plan's last code commit with no product change in between (240-02 and 240-03 change documentation only). A targeted run of any of them would be a near-full run of the same tree.

## Deltas against the last full run on record (`v2.19-debt-full`, 1027/1027)

- `admin-contestants`: +1 (`menu: the admin menu names the jobs page in the admin's locale and offers no factor-analysis link`)
- every other project: 0
- Title pins: none changed. The "Jobs Monitoring" link-name pins (`adminLoginPage.fixture.ts:166,268`, `admin-access.spec.ts:94`, `perm-closed-project.spec.ts:155`) find the front-page button, whose literal this plan does not change, and the en title now equals it.

## Checks

- `vitest run src/lib/routes/routeConsistency.test.ts scripts/translation-review`: 113 passed; `vitest run src/lib/i18n`: 3106 passed
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings
- `yarn typecheck:tests`, eslint on the touched files, prettier: clean; `yarn assert:i18n-catalog-namespaces`: 0 violations
- Unchanged, as D-08 requires: `route.ts` (`AdminAppFactorAnalysis`), `adminApp.factorAnalysis.json` ×7, `adminApp.common.json` ×7, `lib/admin/features.ts`

## Deviations

- The test went into `admin-contestants.spec.ts` instead of `admin-access.spec.ts` (planned in revision before execution).
- `.env` keys filled (see Red run). The stack lock was found held by `dockerd`/`containerd`, which had inherited the `flock` descriptor when `openvaa-stack-up` started them under the lock; the descriptor was closed in both daemons (gdb `close(3)`), and this plan's later runs use `flock -o` so no child keeps the lock.

## Left for others

- The Admin front page's own "Jobs Monitoring" button literal (`R/+page.svelte:32`) belongs to v2.20's FRONT-04; recorded in the audit and the STATE.md ownership table.
