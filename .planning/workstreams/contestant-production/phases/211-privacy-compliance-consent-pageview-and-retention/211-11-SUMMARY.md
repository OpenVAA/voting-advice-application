---
phase: 211-privacy-compliance-consent-pageview-and-retention
plan: 11
subsystem: analytics
tags: [privacy, consent, contestant-app, terms-of-use, notice, a11y, e2e]
requires:
  - "211-06: buildConsentPrompt, buildPrivacySections, privacy.notice.optIn.label, privacy.notice.page.link"
  - "211-09: contestantConsent, setDataConsent writes the route app's key, legacy contestantDataConsent dropped"
  - "211-10: ConsentNotice, noticeConfigFor, equal-prominence DataConsent"
provides:
  - "UsageDataOptIn: the Contestant prompt (title h2 + ConsentNotice, aria-describedby) above an unticked checkbox; ticked only when contestantConsent is granted; writes granted/denied on change only; renders nothing without notice facts"
  - "TermsOfUseGate: acceptance writes no consent; opt-in shown when shouldShowConsentChoice AND buildConsentPrompt is defined; otherwise, with a provider active, one link line privacy.notice.page.link to ContestantAppPrivacy"
  - "TermsOfUse: registry statement and other terms only; reads no analytics state; no privacy.usageData.* reference left in production source"
  - "sendPolicy.shouldShowConsentChoice (replaces shouldShowContestantOptOut)"
  - "Contestant privacy page: TermsOfUse, buildPrivacySections('contestant') via ConsentNotice (test id contestant-privacy-notice), DataConsent inline after the usage-data section when a choice can be asked"
  - "test ids contestant.terms.usageDataOptIn (terms-usage-data-opt-in), contestant.privacy.notice"
affects: [211-12, 211-13]
tech-stack:
  added: []
  patterns:
    - "A Contestant consent surface (opt-in, privacy control) is shown exactly when shouldShowConsentChoice holds and buildConsentPrompt is defined, so consent is never asked without the notice"
key-files:
  created:
    - apps/frontend/src/lib/contestant/components/termsOfUse/UsageDataOptIn.svelte
    - apps/frontend/src/lib/contestant/components/termsOfUse/UsageDataOptIn.type.ts
    - apps/frontend/src/lib/contestant/components/termsOfUse/UsageDataOptIn.svelte.test.ts
  modified:
    - apps/frontend/src/lib/contestant/components/termsOfUse/TermsOfUse.svelte
    - apps/frontend/src/lib/contestant/components/termsOfUse/TermsOfUse.svelte.test.ts
    - apps/frontend/src/lib/contestant/components/termsOfUse/index.ts
    - apps/frontend/src/lib/contestant/gates/TermsOfUseGate.svelte
    - apps/frontend/src/lib/contestant/gates/TermsOfUseGate.svelte.test.ts
    - apps/frontend/src/lib/contexts/app/tracking/sendPolicy.ts
    - apps/frontend/src/lib/contexts/app/tracking/sendPolicy.test.ts
    - apps/frontend/src/routes/contestant/privacy/+page.svelte
    - tests/tests/utils/testIds.ts
    - tests/tests/fixtures/contestant/contestantTermsOfUsePage.fixture.ts
    - tests/tests/fixtures/contestant/contestantPrivacyPage.fixture.ts
    - tests/tests/specs/contestant/contestant-terms-tracking.spec.ts
    - tests/tests/specs/contestant/contestant-entry-scan.spec.ts
    - tests/tests/utils/testCredentials.ts
    - tests/tests/utils/messages.ts
    - tests/tests/utils/messages.test.ts
    - tests/playwright.config.ts
  deleted:
    - apps/frontend/src/lib/contestant/components/termsOfUse/TrackingOptOut.svelte
    - apps/frontend/src/lib/contestant/components/termsOfUse/TrackingOptOut.svelte.test.ts
    - apps/frontend/src/lib/contestant/components/termsOfUse/TrackingOptOut.type.ts
key-decisions:
  - "The opt-in's notice sits ABOVE the checkbox, not below it: the 211-06 label `privacy.notice.optIn.label` reads 'as described above'. The box points to the notice with aria-describedby."
  - "The opt-in (and the privacy page's control) needs `buildConsentPrompt` to be defined as well as `shouldShowConsentChoice`: without the notice facts no consent is asked, and the gate shows the privacy-page pointer instead."
  - "The opt-in's label uses plain flex classes rather than DaisyUI `.label`, whose `white-space: nowrap` and 60% text colour do not suit a sentence-long label."
  - "PRIV-03 ticked. PRIV-07 and PRIV-08 stay open until the Admin App's privacy page and texts (211-12)."
requirements-completed: [PRIV-03]
duration: ~120 min
completed: 2026-11-30
---

# Phase 211 Plan 11: Contestant unticked opt-in and Contestant privacy page Summary

**Accepting the Contestant App's terms of use no longer counts as consent and writes nothing. Under the terms, the gate shows the Contestant App's usage-data notice, built from the live configuration, and a separate checkbox that is unticked by default. Only that box writes `contestantConsent`. The terms text has lost its "by accepting the terms … you allow" section. The Contestant privacy page now shows the notice-model sections, and a grant can be withdrawn there with one click.**

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | The unticked opt-in, and a gate that never writes consent on acceptance (TDD) | `2d7863380` (test, red), `822352504` (feat) |
| — | Prettier on the gate test (left unformatted by Task 1's commit) | `03567b190` (style) |
| 2 | Contestant privacy page on the notice model, E2E, targeted runs | `56c27e30e` |

## What was built

- **`UsageDataOptIn.svelte`:**
  - It shows the Contestant prompt from `buildConsentPrompt(noticeConfigFor('contestant', …))`. The first part is an `h2` title. The rest goes into a `ConsentNotice` with an id from `$props.id()`. Then comes a native checkbox labelled `privacy.notice.optIn.label`, with `aria-describedby` pointing at the notice.
  - The box is `checked` only when `ctx.userPreferences.current.contestantConsent?.consent === 'granted'`.
  - `onchange` calls `setDataConsent(granted ? 'granted' : 'denied')`. Mounting the box writes nothing.
  - Without a prompt (no facts, inactive, free mode, `trackEvents` off) it renders nothing.
- **`TermsOfUseGate.svelte`:**
  - The `optOut` state and the acceptance-time `setDataConsent` call are gone. `handleSubmit` only records the acceptance and reruns the loads.
  - It renders `UsageDataOptIn` when `shouldShowConsentChoice(policy)` holds and a prompt exists.
  - Otherwise, while `projection.active`, it renders one line: a link to `ContestantAppPrivacy` with `privacy.notice.page.link`.
  - The docblock has been rewritten in the present tense.
- **`TermsOfUse.svelte`:** the usage-data section, `showUsageData` and the app-context read are gone. The docblock now says that usage data is never part of the terms.
- **`sendPolicy.ts`:** `shouldShowContestantOptOut` is renamed to `shouldShowConsentChoice` and has a new TSDoc comment. The test asserts that the old export no longer exists.
- **`routes/contestant/privacy/+page.svelte`:**
  - The page shows `TermsOfUse`, then `buildPrivacySections` for the Contestant App, split after the `events` section. The first part carries the test id `contestant-privacy-notice`.
  - `DataConsent description="inline"` sits after the usage-data section when `shouldShowConsentChoice` holds and a prompt exists. The remaining sections follow.
  - The Home button and its test id are unchanged.
  - The docblock has been rewritten.
- **E2E:**
  - `testIds.contestant.terms.usageDataOptIn` and `testIds.contestant.privacy.notice` are new.
  - The terms fixture's opt-out methods are renamed for the opt-in. `expectUsageDataInTerms` is now `expectNoUsageDataInTerms`, which checks for no "By accepting the terms of use, you allow" text and no heading named exactly "Usage data".
  - The privacy fixture gains `expectNotice`, `expectGranted`, `grant` and `goHome`.
  - `contestant-terms-tracking.spec.ts` has been rewritten (see below).

## Verification

### Unit tests and checks

- **Red** (`2d7863380`): 1068 failures, each for its intended reason:
  - the gate wrote `granted` on an unticked acceptance;
  - the gate showed no privacy-page pointer;
  - `TermsOfUse` rendered `privacy.usageData.*`;
  - `UsageDataOptIn` did not exist;
  - `shouldShowConsentChoice` was missing.
- **Green:**
  - `test:unit src/lib/contestant src/lib/contexts/app/tracking/sendPolicy.test.ts src/routes/contestant`: 3255 passed.
  - Root `yarn test:unit`: 27/27 tasks.
  - `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
  - `yarn lint:check`: exit 0.
  - `yarn format:check`: clean.
  - `yarn build`: 14/14 tasks.
- **Acceptance greps:**
  - `TrackingOptOut.svelte` is gone.
  - `rg "TrackingOptOut|shouldShowContestantOptOut|optOut"` over production sources finds nothing.
  - `rg "privacy\.usageData" apps/frontend/src` (excluding generated files and tests) finds nothing.
  - `TermsOfUse.svelte` has no "usageData" or "usage data" line.
  - `buildPrivacySections` is in the privacy page.
  - `rg "terms-tracking-opt-out|trackingOptOut" tests/tests` finds nothing.

### E2E

Every run used `flock -o tests/e2e-runs/.stack-run.lock`, `--no-watch` and `--no-db-reset`. Every run had 0 preflight failures, no void marker and `restore: ok`.

**Red run** (`tests/e2e-runs/211-11-red-analytics-default-standalone`):
- **Setup:** the new spec and fixtures, with the app files of Task 1's parent `2d7863380` checked out file by file and restored afterwards.
- **Result:** exit 1, 2 failed, 5 did not run, 25 passed.
- **Cause:** both failures were `getByTestId('terms-usage-data-opt-in')` not visible, because the old view has only the opt-out box. The rest of the serial describe did not run.

**Green runs:**

| Project | Run dir | Result |
| ------- | ------- | ------ |
| analytics-default-standalone (`PLAYWRIGHT_ANALYTICS_STANDALONE=1`) | `211-11-analytics-default-standalone` and, after the privacy-page axe scan was added, `211-11-analytics-default-standalone-2` | exit 0, 32 passed (both) |
| contestant-terms-gate-phone | `211-11-contestant-terms-gate-phone` | exit 0, 6 passed |
| contestant-a11y-scan | `211-11-contestant-a11y-scan` | exit 0, 45 passed |
| contestant-entry-scan | `211-11-contestant-entry-scan` | exit 0, 44 passed |
| contestant-journey | `211-11-contestant-journey` | exit 0, 7 passed |
| contestant-email-registration | `211-11-contestant-email-registration` | exit 0, 19 passed |
| contestant-code-registration | `211-11-contestant-code-registration` | exit 0, 8 passed |
| contestant-identity-provider | `211-11-contestant-identity-provider` | exit 0, 638 passed (dependency chain included, 31.8 min) |

**What the new spec covers.** Each point maps to a letter in the plan:
- (a) the box is unticked on a fresh device;
- (b) accepting with it unticked sends zero relay requests on the home or on the next document (the privacy page, after the home's page-hide flush), and stores no `contestantConsent`;
- (c) ticking the box stores `granted`, and after acceptance `menu_open` and `view` events are sent with a UUIDv7 visit id;
- (d) on the privacy page, the user grants, sees a send, then declines with one click; after that, nothing is sent on that page or after the client navigation Home;
- (e) the axe scan of the terms view now anchors on the opt-in box, and a new axe scan covers the Contestant privacy page with its notice and control;
- (f) the terms view has no acceptance-implies-consent text and no "Usage data" heading.

**Test-count deltas** against the last full run, from `--list --no-deps`:
- analytics-default-standalone: 30 → 30, **0**.
- The full-run host of the same spec, `voter-prefs-tracking`: **0**.
- Every other project: 0. Only a comment changed in contestant-entry-scan.

**Title pins** in `contestant-terms-tracking.spec.ts`, in both analytics-default-standalone and voter-prefs-tracking:

| Removed | Added |
| ------- | ----- |
| as the user who will accept without opting out › the opt-out box is shown, unticked and accessible | as the user who will tick the box › the opt-in box is shown unticked, accessible and apart from the terms |
| as the user who accepts without opting out › accepting without ticking grants | as the user who ticks the box › ticking the box grants, and the Contestant views after accepting are sent |
| as the user who accepts with the opt-out ticked › accepting with the box ticked refuses | as the user who accepts with the box unticked › accepting with the box unticked stores no consent and sends nothing |
| on the privacy page and in the session › the choice can be changed on the privacy page | on the privacy page and in the session › a grant is withdrawn on the privacy page in one click, and nothing is sent after it |
| the opt-out box in the light and the dark theme › the unchecked opt-out box has a border of at least 3:1 contrast in the light and the dark theme | the opt-in box in the light and the dark theme › the unchecked opt-in box has a border of at least 3:1 contrast in the light and the dark theme |

Two titles are unchanged: "as the same user at 320 px wide › the view reflows at 320 px" and "the device holds only allow-listed state".

## Deviations from Plan

### Auto-fixed Issues

**1. [Plan detail] The notice is above the box, not below it**
- **Issue:** the plan said "notice parts below it", but the 211-06 label reads "…collected as described above".
- **Fix:** the notice comes first and the box points to it with `aria-describedby`.

**2. [Rule 2 - Critical] No consent without the notice**
- **Issue:** `shouldShowConsentChoice` does not check the notice facts.
- **Fix:** the gate and the privacy page also require `buildConsentPrompt(...) !== undefined`. When the facts are missing, the gate shows the privacy-page pointer, and a unit test covers this. `UsageDataOptIn` also renders nothing without a prompt.

**3. [Rule 3 - Blocking] The privacy page's rename landed in Task 1's commit**
- **Issue:** the rename to `shouldShowConsentChoice` broke the page's import, so Task 1's commit carries the page with only the rename and docblock fixes. The rebuild landed in Task 2.

**4. [Rule 3 - Blocking] Stale test-side texts updated (not in the file list)**
- `testCredentials.ts`: comments on the granting and refusing users.
- The `voter-prefs-tracking` comment in `playwright.config.ts`.
- The privacy-page comment in `contestant-entry-scan.spec.ts`.
- `messages.test.ts` and `messages.ts`: they used `privacy.usageData.title` as their example nested key, and now use `notice.page.title`. Plan 13 can therefore retire the `privacy.usageData.*` keys without breaking this test.

**5. [Added coverage] An axe scan of the Contestant privacy page with its control**
- The must-have says that the opt-in and the privacy page pass the axe gate, and contestant-entry-scan scans that page only without a control, because the base dataset has `trackEvents` off.
- The scan runs inside the withdrawal test, so test counts do not change.

**6. A style commit** (`03567b190`) formats the gate test, which Task 1's commit left unformatted.

## Requirement status

- **PRIV-03 ticked.** All of its conditions hold:
  - the opt-in is separate and unticked;
  - it is independent of the acceptance (unit tests and E2E (b), which saw 0 relay requests and no stored choice);
  - the old opt-out key is never read (211-09).
- **PRIV-07 open.** The voter and Contestant pages are done, and the Admin page comes in 211-12.
- **PRIV-08 open.** The voter and Contestant texts show the retention period; tick it when the Admin texts do (211-12).

## Notes for later plans

- **211-12:** the Admin prompt can reuse the same pattern: `shouldShowAdminPrompt` plus a defined `buildConsentPrompt`, with `ConsentNotice` and `DataConsent`.
- **211-13:**
  - Nothing in `apps/frontend/src` outside generated files references `privacy.usageData.*` or `privacy.trackingOptOut.*`, so both key groups can be retired. `privacy.trackingOptOut.label` lost its last user along with `TrackingOptOut`.
  - The phase-end full run must expect the renamed titles above in `voter-prefs-tracking`.

## Known Stubs

None.

## Threat Flags

None. Status of the plan's threats:
- **T-211-34** (mitigated): the acceptance handler writes no consent. Covered by a unit test ("accept with box unticked writes no consent") and by E2E (b).
- **T-211-35** (mitigated): the box starts unticked unless `granted` is stored. Covered by unit tests over denied, indetermined, none and a grant from another app.
- **T-211-36** (accepted): the notice part `privacy.notice.scope.perBrowser` is shown with the opt-in.

## TDD Gate Compliance

- Task 1: `test(211-11)` `2d7863380` comes before `feat(211-11)` `822352504`, and the red run was seen.
- Task 2 is type auto: its E2E changes were seen red on Task 1's parent, then green.

## Self-Check: PASSED
