---
phase: 211-privacy-compliance-consent-pageview-and-retention
plan: 12
subsystem: analytics
tags: [privacy, consent, admin-app, notice, a11y, e2e]
requires:
  - "211-06: buildConsentPrompt, buildPrivacySections, privacy.notice.prompt.admin.*, privacy.notice.page.title"
  - "211-09: adminConsent, shouldShowAdminPrompt, setDataConsent writes the route app's key"
  - "211-10: ConsentNotice, noticeConfigFor, equal-prominence DataConsent, DataConsentPopup"
  - "211-11: shouldShowConsentChoice; a consent surface needs buildConsentPrompt defined"
provides:
  - "ROUTE.AdminAppPrivacy (/admin/privacy), outside the protected group, no entry route, in PAGEVIEW_ROUTES with no params"
  - "Admin privacy page: buildPrivacySections('admin') via ConsentNotice, DataConsent inline after the usage-data section when shouldShowConsentChoice holds and a prompt exists; test ids admin-privacy-content, admin-privacy-return"
  - "AdminNav: Privacy item (privacy.notice.page.title) in the signed-in and the signed-out group"
  - "DataConsentPopup app prop (default 'voter'): prompt, title and test ids `${app}-consent-prompt` / `${app}-consent-notice`"
  - "admin (protected) layout: onMount queues DataConsentPopup { app: 'admin' } when shouldShowAdminPrompt holds and buildConsentPrompt('admin') is defined"
  - "test ids admin.consentPrompt, admin.privacy.content, admin.privacy.returnButton"
affects: [211-13]
tech-stack:
  added: []
  patterns:
    - "Every app's consent prompt is one DataConsentPopup with an app prop; the choice it records is the route app's key, so the prompt of one app can never write another app's choice"
key-files:
  created:
    - apps/frontend/src/routes/admin/privacy/+page.svelte
    - apps/frontend/src/routes/admin/privacy/page.svelte.test.ts
    - apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/layout.consentPrompt.svelte.test.ts
  modified:
    - apps/frontend/src/lib/routes/route.ts
    - apps/frontend/src/lib/routes/appGates.test.ts
    - apps/frontend/src/lib/analytics/pageviewRoutes.ts
    - apps/frontend/src/lib/dynamic-components/navigation/admin/AdminNav.svelte
    - apps/frontend/src/lib/dynamic-components/dataConsent/popup/DataConsentPopup.svelte
    - apps/frontend/src/lib/dynamic-components/dataConsent/popup/DataConsentPopup.type.ts
    - apps/frontend/src/lib/dynamic-components/dataConsent/popup/DataConsentPopup.svelte.test.ts
    - apps/frontend/src/routes/admin/(protected)/+layout.svelte
    - tests/tests/utils/testIds.ts
    - tests/tests/specs/admin/admin-account-flows.spec.ts
    - tests/tests/specs/voter/analytics-privacy.spec.ts
    - tests/tests/specs/admin/admin-access.spec.ts
    - tests/tests/setup/admin/admin-auth.setup.ts
    - tests/tests/fixtures/shared/relayCapture.fixture.ts
key-decisions:
  - "The Admin menu's Privacy items carry no data-testid: a data-testid on a NavItem replaces its `nav-menu-item` id, which the shared menu reader needs. The items are found by link target and name, as the Contestant menu's are."
  - "The Admin privacy page has no hero and no terms block: the Admin App has neither. Its main button leads to the Admin home signed in and to the Admin login signed out."
  - "`/admin/privacy` is public by construction (outside `(protected)`, not an entry route); appGates is unchanged, and a unit test states it."
  - "The prompt is queued on the protected layout's mount, so it can also open over a gate view (the set-password view) on that first page; the gate stays under it and is answered after the choice. Accepted: the prompt asks once and dismissing is a decline."
  - "A spec or setup that signs in to the Admin App to test something other than consent stores an Admin decline first (`seedAdminConsentDeclined`); the stored admin session carries it."
  - "PRIV-04, PRIV-07 and PRIV-08 ticked: the Admin App now has its own prompt and privacy page, and its texts show the retention period like the other two apps'."
requirements-completed: [PRIV-04, PRIV-07, PRIV-08]
duration: ~160 min (about 125 of it E2E runs)
completed: 2026-11-30
---

# Phase 211 Plan 12: Admin opt-in prompt, Admin privacy page and menu item Summary

**The Admin App now asks its own unticked opt-in once, on the first protected page an administrator reaches, through the same `DataConsentPopup` as the voter app, with the Admin App's own notice and equal agree and decline. Only that choice (`adminConsent`) lets the Admin App send events. The Admin App has a privacy page at `/admin/privacy`, open signed in and signed out, linked from the Admin menu in both states, built from the live configuration and withdrawing a grant in one click.**

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | Admin privacy route, menu item and page (TDD) | `5da967087` (test, red), `e0c71903b` (feat) |
| 2 | The Admin App's own opt-in prompt (TDD) | `3308d5d8c` (test, red), `3df99934b` (feat) |
| 3 | Admin E2E: menu link, prompt, own consent only; targeted runs | `774ab53fd` (test), `e598756f7` (fix), `d3ad5b045` (fix) |

## What was built

- **`route.ts`:** `AdminAppPrivacy: '/admin/privacy'`, beside the unprotected Admin routes.
- **`pageviewRoutes.ts`:** `/admin/privacy` listed with no params. The route-tree walk fails without it (checked: 3 failures naming `/admin/privacy`).
- **`routes/admin/privacy/+page.svelte`:**
  - Title `privacy.notice.page.title`; `buildPrivacySections(noticeConfigFor('admin', …))` rendered by `ConsentNotice`, split after the `events` section.
  - `DataConsent description="inline"` after that section when `shouldShowConsentChoice` holds and `buildConsentPrompt` is defined (so consent is never asked without the notice facts).
  - Loads no data: the notice and the device-local choice only (T-211-37).
  - Main button `admin-privacy-return`: Admin home signed in, Admin login signed out.
- **`AdminNav.svelte`:** a Privacy item (`icon="privacy"`, `privacy.notice.page.title`) in the signed-in group and in the signed-out group. The docblock now describes the context reads and the items.
- **`DataConsentPopup`:**
  - New `app` prop (default `'voter'`), used for `noticeConfigFor`, so the title is `privacy.notice.prompt.<app>.title`, and for the test ids `${app}-consent-prompt` and `${app}-consent-notice`. The voter layout's call and the voter ids are unchanged.
  - The docblock describes both prompts. The choice is recorded by `DataConsent`, which writes the route app's key.
- **`routes/admin/(protected)/+layout.svelte`:** `onMount` pushes `{ component: DataConsentPopup, props: { app: 'admin' } }` when `shouldShowAdminPrompt(adminCtx.analyticsPolicy.current)` holds and the Admin prompt is defined. The policy's `consent` is the Admin App's own key, so a stored `adminConsent` (granted or denied) stops it, and a voter or Contestant grant does not.

## Verification

### Unit tests and checks

- **Red:**
  - Task 1 (`5da967087`): the page test file failed to import (no page), AdminNav's test failed on the missing route, and the appGates case failed on `ROUTE.AdminAppPrivacy` undefined.
  - Task 2 (`3308d5d8c`): 3 failures — the admin prompt's title and test id, its admin usage-data text, and the layout queueing nothing.
- **Green:**
  - `test:unit src/lib/analytics/pageviewRoutes.test.ts src/lib/dynamic-components/navigation src/routes/admin src/lib/routes`: 474 passed.
  - `test:unit src/lib/dynamic-components/dataConsent src/routes/admin`: 121 passed.
  - Root `yarn test:unit`: 27/27 tasks. `yarn build`: 14/14. `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. `yarn lint:check`: exit 0 (includes `assert:a11y-scan-wiring`, 0 violations). `yarn format:check`: clean.
- **Acceptance greps:** `AdminAppPrivacy` in `route.ts` and twice in `AdminNav.svelte`; `shouldShowAdminPrompt` in the protected admin layout; `buildPrivacySections` in the admin privacy page.

### E2E

Every run used `flock -o tests/e2e-runs/.stack-run.lock`, `--no-watch` and `--no-db-reset`, with 0 preflight failures, no void marker and `restore: ok`. No lint, check or build ran during a run.

**Red runs** (the new specs, with the app files of `53f8a38d2` — AdminNav, the popup and its type, the protected admin layout — and the privacy page removed; `route.ts` kept so the test-side route builder works; restored afterwards):

| Project | Run dir | Result |
| ------- | ------- | ------ |
| admin-account-flows | `tests/e2e-runs/211-12-red-admin-account-flows` | exit 1, 4 failed, 27 passed: both privacy-page scans (`admin-privacy-content` not found) and both menu tests (no Privacy item) |
| analytics-default-standalone (`PLAYWRIGHT_ANALYTICS_STANDALONE=1`) | `tests/e2e-runs/211-12-red-analytics-default-standalone` | exit 1, 2 failed, 32 passed: both Admin prompt tests (`admin-consent-prompt` not found) |

**Green runs:**

| Project | Run dir | Result |
| ------- | ------- | ------ |
| admin-account-flows | `211-12-admin-account-flows` | exit 1, 2 failed, 29 passed — the two menu tests; cause below, fixed in `e598756f7` |
| admin-account-flows | `211-12-admin-account-flows-2` | exit 0, 31 passed |
| analytics-default-standalone (`PLAYWRIGHT_ANALYTICS_STANDALONE=1`) | `211-12-analytics-default-standalone` | exit 0, 34 passed |
| admin-access (perm chain included) | `211-12-admin-access` | exit 1, 12 failed, 605 passed (1.0 h) — the Admin prompt over the sign-in tests; cause below, fixed in `d3ad5b045` |
| admin-access (perm chain included) | `211-12-admin-access-2` | exit 0, 617 passed (29.3 min) |
| perm-closed-project (whole suite as its dependency closure) | `211-12-perm-closed-project` | exit 0, 762 passed (36.9 min) |

**The first green admin-account-flows run** was red for a test-design defect of this plan: the Admin menu's Privacy items carried `data-testid="admin-nav-privacy"`, which `NavItem` spreads over its own `data-testid="nav-menu-item"`, so the shared menu reader (`items().and(link by name)`) found no item. The items now carry no test id, as the Contestant menu's do; the unit test and the E2E find them by link target and name. The rerun was green.

**The first admin-access run** was red, and the cause is this plan's intended behaviour meeting a spec that did not expect it: admin-access runs after `voter-prefs-tracking` on the tracking dataset's settings row (`analytics.trackEvents` on, gated), so the Admin App now asks its own prompt on the first protected page. The 12 failures were the two describes that sign in through the form with an empty storage state (header Log out, protected load): each click on `header-logout` or the login form was intercepted by `admin-consent-prompt`'s dialog. The stored-session describe passed. Fix: `seedAdminConsentDeclined(context)` (in `relayCapture.fixture.ts`, beside `seedStoredPreferences`) stores `adminConsent: denied` before the first page; the `admin-auth` setup uses it, so the stored admin session carries the decline, and both signed-out describes use it in `beforeEach`. The tests test sign-in and sign-out, not consent; the prompt itself is covered in analytics-privacy. The rerun was green.

**perm-closed-project** reads the stored admin session (`ADMIN_STORAGE_STATE`) and renders the admin shell, so it was run too; as the suite's terminal node it pulls every project.

**What the new tests cover:**
- admin-account-flows: the Admin menu on `/admin/login` (signed out) links to `/admin/privacy` and to the login; signed in, on the Admin home, it links to `/admin/privacy` and not to the login, the item opens the page and its main button leads to the Admin home; light and dark axe scans of `/admin/privacy` signed out (`declareEntryScans`, entry `admin-privacy`).
- analytics-privacy (Admin part): an administrator registered by the describe signs in; the Admin prompt opens on the Admin home; zero relay batches with it open (after `reachEveryFlushPoint`); the axe scan of the open prompt (`assertAxeScan`, raw route `AdminAppHome`, content anchor `admin-consent-prompt`) has zero violations; a decline stores `{ adminConsent: 'denied' }` alone, and nothing is sent afterwards, nor on the Admin home opened again on a new document, where the prompt is not asked again; on another fresh context a grant stores `{ adminConsent: 'granted' }` alone, the next navigation (to `/admin/privacy`) sends a `view`, and the page's control says the grant is held. Plan 09's "a voter grant alone yields zero Admin requests" test is kept.

**Test-count deltas** (`--list --no-deps`, before → after this plan):
- admin-account-flows: 25 → 29, **+4** (two scans, two menu tests).
- analytics-default-standalone: 30 → 32, **+2**.
- voter-prefs-tracking (full-run host of the same spec files): 30 → 32, **+2**.
- admin-access: 17 → 17, 0.
- Every other project: 0.

**Title pins (added, none renamed or removed):**
- admin-account-flows: "the Admin App's entry screens › axe accessibility scan — admin-privacy", "… — admin-privacy (dark)", "the Admin App's entry screens › menu: signed out, the Admin menu on the login page links to the privacy page", "the Admin App's entry screens › menu: signed in, the Admin menu on the Admin home links to the privacy page, which leads back to the home".
- analytics-default-standalone and voter-prefs-tracking: "the Admin App's own consent prompt › the prompt opens on the first protected page, sends nothing before the choice, passes the axe scan, and after a decline nothing is sent", "the Admin App's own consent prompt › a grant through the prompt stores the Admin App choice alone, and the next navigation sends a view".

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] Privacy items with a test id were not menu items**
- **Found during:** Task 3, first green run.
- **Issue:** `data-testid` on `NavItem` replaces `nav-menu-item`.
- **Fix:** no test id on the items; `testIds.admin.nav` dropped; tests find the item by href and name.
- **Files:** `AdminNav.svelte`, `AdminNav.svelte.test.ts`, `admin-account-flows.spec.ts`, `testIds.ts`. **Commit:** `e598756f7`.

**2. [Rule 3 - Blocking] admin-access asked the Admin prompt over its sign-in tests**
- **Found during:** Task 3, first admin-access run (12 failed).
- **Fix:** `seedAdminConsentDeclined` in `relayCapture.fixture.ts`; used by `setup/admin/admin-auth.setup.ts` and the two signed-out describes of `admin-access.spec.ts` (none in the plan's file list).
- **Commit:** `d3ad5b045`.

**2b. [Plan detail] A layout unit test file for the prompt queue**
- The plan's Task 2 behaviour lists the queue conditions; they are tested in a new `routes/admin/(protected)/layout.consentPrompt.svelte.test.ts`, mirroring the voter layout's. Not in the plan's file list.

**3. [Plan detail] An appGates unit case instead of an appGates change**
- `/admin/privacy` is public by construction, so `appGates.ts` is untouched and `appGates.test.ts` gains one case (served to both callers: Admin App row, not protected, not an entry route).

**4. [Plan detail] The decline test opens the Admin home again rather than another protected page**
- The jobs and question-info pages poll, so a network-idle settle there is not a usable "hydrated" signal. The Admin home on a new document is a protected page where the layout mounts again, which is what the "asked only once" check needs.

**5. [Session rule] The run lock**
- The plan names `flock tests/e2e-runs/.stack.lock`; that lock is held by dockerd (see STATE), so every run used `flock -o tests/e2e-runs/.stack-run.lock`, as earlier plans of the phase did.

## Requirement status

- **PRIV-04 ticked:** the Admin App asks its own unticked opt-in (unit: queue conditions, prompt writes only through the Admin route's key; E2E: nothing before the choice, nothing after a decline, a `view` only after the Admin grant, a voter grant alone sends nothing from the Admin App).
- **PRIV-07 ticked:** all three apps have a privacy page built from the live configuration with one-click withdrawal, linked from the menu of every page; the Admin page is reachable signed in and signed out and passes axe in both themes. Accepted: under `MaintenancePage` (Admin App unsupported or not accessible) the menu is absent and nothing is collected.
- **PRIV-08 ticked:** retention is a deployment setting (211-01), feedback rate-limit addresses expire (211-02), and every app's prompt and privacy page show the retention period (voter 211-10, Contestant 211-11, Admin here: unit tests assert `privacy.notice.retention` in the Admin prompt and page).

## Notes for 211-13

- The phase-end full run must expect the added titles above in `admin-account-flows` (+4) and `voter-prefs-tracking` (+2).
- `privacy.notice.prompt.admin.*` and `privacy.notice.events.admin` / `free.admin` are now rendered; none of the retired key groups is used by the Admin surfaces.
- The operator checklist's employee-consent question (T-211-39, Working Life Act) is plan 13's.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register:
- **T-211-37** (mitigated): the public page renders only the notice and the device-local choice; no load, no admin data; appGates case shows it is outside the protected group.
- **T-211-38** (mitigated): own key and prompt; E2E with a voter grant → 0 Admin requests, and the Admin prompt stores `adminConsent` alone.
- **T-211-39** (transfer): plan 13's operator checklist.

## TDD Gate Compliance

- Task 1: `test(211-12)` `5da967087` before `feat(211-12)` `e0c71903b`.
- Task 2: `test(211-12)` `3308d5d8c` before `feat(211-12)` `3df99934b`.
- Task 3 is type auto: its E2E tests were seen red on the pre-plan app files, then green.

## Self-Check: PASSED

All created files exist; commits 5da967087, e0c71903b, 3308d5d8c, 3df99934b, 774ab53fd, e598756f7 and d3ad5b045 are in the history.
