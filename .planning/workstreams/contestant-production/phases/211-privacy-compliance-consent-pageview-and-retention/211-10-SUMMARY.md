---
phase: 211-privacy-compliance-consent-pageview-and-retention
plan: 10
subsystem: analytics
tags: [privacy, consent, voter-app, notice, a11y, e2e]
requires:
  - "211-06: buildConsentPrompt, buildPrivacySections, noticeConfigOf, privacy.notice keys"
  - "211-09: per-app consent keys, SendPolicyInput { app, appOpen }, shouldShowVoterPrompt"
provides:
  - "ConsentNotice: renders NoticePart[] / NoticeSection[] as plain text (headingLevel 2|3)"
  - "noticeConfigFor(app, policy, survey): NoticeConfig from ctx.analyticsPolicy.current and the survey settings"
  - "DataConsent: agree and decline as identical `prominent` buttons in one grid; inline line from privacy.notice.choice.current.*"
  - "DataConsentInfoButton: modal with the current app's prompt, or its privacy sections when no prompt applies"
  - "DataConsentPopup: voter prompt from buildConsentPrompt (title = first part), no nested dialog"
  - "(voters)/+layout: queues the prompt when shouldShowVoterPrompt holds AND buildConsentPrompt is defined"
  - "voter privacy page: buildPrivacySections, DataConsent after the usage-data section when a choice exists"
  - "test ids voter-consent-notice, voter-privacy-notice"
affects: [211-11, 211-12, 211-13]
tech-stack:
  added: []
  patterns:
    - "A surface that asks or describes consent derives its text and its visibility from the same NoticeConfig: a prompt or a control is shown exactly when buildConsentPrompt is defined (plus relayUsable for the control)"
key-files:
  created:
    - apps/frontend/src/lib/dynamic-components/dataConsent/ConsentNotice.svelte
    - apps/frontend/src/lib/dynamic-components/dataConsent/ConsentNotice.type.ts
    - apps/frontend/src/lib/dynamic-components/dataConsent/ConsentNotice.svelte.test.ts
    - apps/frontend/src/lib/dynamic-components/dataConsent/noticeConfig.ts
    - apps/frontend/src/routes/(voters)/layout.consentPrompt.svelte.test.ts
  modified:
    - apps/frontend/src/lib/dynamic-components/dataConsent/DataConsent.svelte
    - apps/frontend/src/lib/dynamic-components/dataConsent/DataConsent.svelte.test.ts
    - apps/frontend/src/lib/dynamic-components/dataConsent/DataConsentInfoButton.svelte
    - apps/frontend/src/lib/dynamic-components/dataConsent/index.ts
    - apps/frontend/src/lib/dynamic-components/dataConsent/popup/DataConsentPopup.svelte
    - apps/frontend/src/lib/dynamic-components/dataConsent/popup/DataConsentPopup.svelte.test.ts
    - apps/frontend/src/lib/contexts/app/tracking/sendPolicy.ts
    - apps/frontend/src/lib/contexts/app/tracking/sendPolicy.test.ts
    - apps/frontend/src/routes/(voters)/+layout.svelte
    - apps/frontend/src/routes/(voters)/privacy/+page.svelte
    - apps/frontend/src/routes/(voters)/privacy/page.svelte.test.ts
    - tests/tests/fixtures/voter/consentPrompt.fixture.ts
    - tests/tests/fixtures/voter/voter-journey.fixture.ts
    - tests/tests/fixtures/contestant/contestantPrivacyPage.fixture.ts
    - tests/tests/utils/testIds.ts
    - tests/tests/specs/voter/voter-prefs-tracking.spec.ts
    - tests/tests/specs/voter/analytics-gpc.spec.ts
    - tests/tests/specs/voter/voter-tracking-consent-free.spec.ts
    - tests/tests/specs/a11y/a11y-smoke.spec.ts
key-decisions:
  - "Both consent buttons use Button variant `prominent` (full width, filled base-300, normal label size). With it, the button's class string does not depend on the icon, so the check mark on the current choice does not change the classes. `secondary` was rejected because it shrinks the label (`small-label`)."
  - "The voter prompt holds the whole notice, so it no longer has an information button or a nested dialog. The E2E test of an Escape inside that dialog is retired along with the dialog."
  - "The inline current-choice line uses the plain `privacy.notice.choice.current.*` sentences, without a date: the 211-06 keys carry no date parameter."
  - "The privacy page shows the consent control exactly when `buildConsentPrompt(config)` is defined and `relayUsable` holds. The page's control and the prompt therefore share one condition: active, facts present, gated mode, trackEvents on, voter app open, and no GPC."
  - "`shouldShowVoterPrompt` no longer accepts `voterAppAccessible`, because `appOpen` covers it. The layout still returns before queueing anything while `access.voterApp` is off."
  - "PRIV-06 is ticked. PRIV-07 stays open until the Contestant and Admin privacy pages land (211-11 and 211-12). PRIV-08 stays open, as STATE records, until those pages show the retention period."
requirements-completed: [PRIV-06]
duration: ~85 min
completed: 2026-11-30
---

# Phase 211 Plan 10: Voter Article 9 prompt, equal prominence, voter privacy page Summary

**The voter consent prompt and the voter privacy page are now built from the live configuration by the 211-06 notice model. They are rendered as plain text by a new `ConsentNotice` component. Agree and decline are identical buttons, and a decline on the privacy page withdraws a grant in one click. The prompt is queued only when the send policy asks for a choice and the configuration gives a prompt.**

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 1 | ConsentNotice renderer and the equal-prominence DataConsent control (TDD) | `0e4cfe9c8` (test, red), `569cc5d09` (feat) |
| 2 | The voter prompt and the voter privacy page from the live configuration (TDD) | `e5b835eac` (test, red), `9bdb9e90d` (feat) |
| 3 | E2E fixtures, test ids and the targeted runs (axe included) | `c81aec531` |

## What was built

- **`ConsentNotice.svelte`** renders `parts` as one `<p>` each, then each section as an `h2` or `h3` (`headingLevel`) followed by its parts. Every sentence is `{t(part.key, part.params)}`, never `{@html}`.
- **`noticeConfig.ts` (`noticeConfigFor`)** builds the `noticeConfigOf` input from `ctx.analyticsPolicy.current` and `appSettings.survey`. `surveyLinkShown` is true only in the voter app, and only when `survey.showIn` is non-empty.
- **`DataConsent.svelte`:**
  - It renders agree, then decline, in one `grid-cols-1 sm:grid-cols-2` grid. Both buttons have `variant="prominent"` and `iconPos="left"`, and there is no `color="warning"`.
  - The current choice is disabled and marked with a check.
  - `description="inline"` adds the `privacy.notice.choice.current.{granted,denied,none}` line.
  - It no longer reads `common.privacy.dataCollection.content`, `privacy.dataCollection.info` or `privacy.dataConsentIntro.*`.
- **`DataConsentInfoButton.svelte`:** its modal shows the current app's prompt, or that app's privacy sections when no prompt applies. Both come from the live configuration.
- **`DataConsentPopup.svelte`:**
  - The dialog title is the first prompt part, `privacy.notice.prompt.voter.title`. The body is `ConsentNotice` with the remaining parts and has the test id `voter-consent-notice`. The control follows with `description="none"`.
  - The test id `voter-consent-prompt` and the rule that closing without a choice records `denied` are unchanged.
  - `dynamic.privacy.dataConsentIntro.popup` and the information button are gone.
- **`(voters)/+layout.svelte`:** `onMount` queues the popup only when both of these hold:
  - `shouldShowVoterPrompt(ctx.analyticsPolicy.current)`;
  - `buildConsentPrompt(noticeConfigFor('voter', …))` is defined.

  The layout still returns first while `access.voterApp` is off.
- **`(voters)/privacy/+page.svelte`:**
  - The page shows `dynamic.privacy.content`, then the `buildPrivacySections` sections up to and including `events` (test id `voter-privacy-notice`), then the `DataConsent` control (inline) when a choice exists, then the remaining sections, then the cookies text.
  - The `privacy.analytics.*` blocks are gone, and the page docblock now describes the live-configuration text.

## Verification

### Unit tests and checks
- **Red runs:**
  - Task 1: 12 failures, all in ConsentNotice and DataConsent.
  - Task 2: 11 failures across the popup, the privacy page and the layout. Each failed for its intended reason: the old title, the `privacy.analytics.*` text, and the queueing despite missing facts.
- **Green:**
  - `test:unit src/lib/dynamic-components/dataConsent src/routes/(voters) src/lib/contexts/app/tracking`: 1217 passed.
  - `yarn test:unit` (root): 27/27 tasks. Frontend reported 16031 passed and 33 skipped. `@openvaa/dev-seed` had 74 files passed; the plan-09 failure did not recur.
  - `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
  - `yarn lint:check`: exit 0.
  - `yarn build`: 14/14 tasks.
- **Acceptance greps:**
  - No `color="warning"` or `variant="main"` in `DataConsent.svelte`.
  - No `@html` in `ConsentNotice.svelte`.
  - `buildConsentPrompt` is in the popup, and `buildPrivacySections` is on the privacy page.
  - Neither `privacy.analytics.content` nor `dataConsentIntro.popup` appears in either file.
  - `rg "agree to share my data" tests/tests` finds nothing.

### E2E

Every run used `flock -o tests/e2e-runs/.stack-run.lock`, `--no-watch` and `--no-db-reset`. Every run had 0 preflight failures, no void marker and `restore: ok`.

**Red run** (`tests/e2e-runs/211-10-red-analytics-default-standalone`):
- **Setup:** the new spec and fixtures, with the three Task 2 app files at `569cc5d09`.
- **Result:** exit 1, 8 failed, 3 did not run, 21 passed.
- **The new test:** it failed at `getByRole('dialog', { name: /may we collect your answers for research/i })` with "element(s) not found".
- **The other failures:** each comes from the old title, or from the old privacy-page text (`privacy.analytics.gpc`).

**Green runs:**

| Project | Run dir | Result | `--list --no-deps` before → after | Delta |
| ------- | ------- | ------ | --------------------------------- | ----- |
| analytics-default-standalone (`PLAYWRIGHT_ANALYTICS_STANDALONE=1`) | `211-10-analytics-default-standalone` | exit 0, 32 passed | 29 → 30 | **+1** |
| analytics-consent-free (`… ANALYTICS_PROVIDER=log ANALYTICS_CONSENT_MODE=free`) | `211-10-analytics-consent-free` | exit 0, 7 passed | 5 → 5 | 0 |
| a11y-smoke | `211-10-a11y-smoke` | exit 0, 20 passed | 18 → 18 | 0 |
| voter-journey | `211-10-voter-journey` | exit 0, 4 passed | 2 → 2 | 0 |
| voter-journey-mobile | `211-10-voter-journey-mobile` | exit 0, 3 passed | 1 → 1 | 0 |
| voter-pageview-only | `211-10-voter-pageview-only` | exit 0, 3 passed | 1 → 1 | 0 |
| contestant-entry-scan (its privacy-page fixture changed) | `211-10-contestant-entry-scan` | exit 0, 44 passed | unchanged | 0 |
| perm-access-disable (serves the changed voter layout) | `211-10-perm-access-disable-2` | exit 0, 266 passed (chain included) | unchanged | 0 |

The full-run project `voter-prefs-tracking` hosts the same spec files as analytics-default-standalone, so it also gains **+1** (29 → 30). The phase-end full run (211-13) covers it.

**The first perm-access-disable run** (`tests/e2e-runs/211-10-perm-access-disable`) was red, and the cause is diagnosed:
- **What failed:** exit 1, 1 failed, 33 did not run, 232 passed. The failure was `[voter-journey] full voter journey end-to-end`: a `settleAfterClientNavigation` stage-2 timeout, with the question document GET `net::ERR_ABORTED`.
- **Cause:** `devserver.log` shows, at 17:37:33, a `page reload .svelte-kit/generated/client/nodes/*.js` of every route node. It was set off by the `yarn lint:check` I ran alongside the run: the lint's `svelte-kit sync` regenerated `.svelte-kit/generated`, and Vite reloaded every open page.
- **Rerun:** made with nothing else running, it was green (above) with zero `page reload` lines.
- **Lesson:** no `svelte-kit sync` (lint, check, build) may run while an E2E run is in flight.

**Title pins:**
- Removed (voter-prefs-tracking.spec.ts): "the information dialog inside the consent prompt › an Escape in the information dialog closes that dialog alone, and the next Escape declines the prompt". The dialog no longer exists.
- Added: "the text and the buttons of the consent prompt › the prompt names the controller and the retention period of the server, claims no anonymity, and draws agree and decline the same". This test reads `ANALYTICS_CONTROLLER_NAME` and `ANALYTICS_RETENTION_DAYS` from the `.env` the wrapper starts the server from. It requires a bounding box within 1 px and the same computed background, colour, font size, weight and border.
- Added: "the accessibility of the consent prompt › axe accessibility scan — the privacy page with its notice and consent control".
- No title was renamed.

**Visual regression:** `visual-regression.spec.ts` captures neither the prompt nor the privacy page, so no baseline needs regenerating.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Added a shared `noticeConfig.ts` helper**
- **Issue:** the popup, the layout, the privacy page and the info button all need the same `noticeConfigOf` input built from the policy and the survey settings.
- **Fix:** one exported helper, `noticeConfigFor`, in the dataConsent barrel. It is not in the plan's file list.
- **Commit:** `569cc5d09`

**2. [Rule 1 - Cleanup of a shim] `voterAppAccessible` dropped from `shouldShowVoterPrompt`**
- **Issue:** plan 09 kept it only so this layout compiled unchanged, and the layout no longer passes it.
- **Fix:** removed it from `sendPolicy.ts`, and removed its one test from `sendPolicy.test.ts`. Neither file is in the plan's list.
- **Commit:** `9bdb9e90d`

**3. [Rule 3 - Blocking] More E2E files on the new labels and texts**
- **Issue:** these files still asserted the retired labels or texts:
  - `voter-tracking-consent-free.spec.ts` asserted `privacy.analytics.content.free` and the old decline label;
  - `contestantPrivacyPage.fixture.ts` held the old labels;
  - the privacy comments in `a11y-smoke.spec.ts` were stale.
- **Fix:**
  - The consent-free spec now reads `privacy.notice.free.voter`.
  - The contestant fixture now imports the labels from `consentPrompt.fixture.ts`.
  - `analytics-gpc.spec.ts` asserts `privacy.notice.pageview.gpc` instead of `privacy.analytics.gpc`. This goes beyond "label updates only", because the old text is no longer rendered.
  - Both specs drop their heading-named-like-the-prompt check, which is now vacuous. The button absence checks remain.
- **Commit:** `c81aec531`

**4. [Plan detail] Information dialog removed from the prompt**
- **Issue:** the prompt body is now the full notice, so the nested information dialog has nothing to add.
- **Fix:**
  - Removed from the fixture: `CONSENT_INFO_BUTTON` and `openInformation`.
  - Retired with the dialog: its E2E test (−1) and its unit test.
  - `DataConsentInfoButton` remains for `description="modal"`, which no surface uses today.

**5. [Plan detail] Choices that differ from the plan's text**
- The control states the current choice without a date, because the 211-06 keys have no date parameter.
- The buttons use `variant="prominent"` rather than `secondary`; the reason is under key-decisions.

**6. [Verify command] `--list` under `PLAYWRIGHT_ANALYTICS_STANDALONE=1` needs `--project`**
- The plan's `<automated>` line runs `--list` without `--project`, and the config refuses that. I listed per project instead.

**7. [Added coverage] An axe scan of the voter privacy page with its control**
- a11y-smoke's base dataset has `trackEvents` off, so the control is never rendered there.
- The new scan runs in voter-prefs-tracking, after the prompt is declined with Escape.

### Contestant App side effect (intended)

The Contestant privacy page also renders `DataConsent` inline. It now shows the same equal buttons ("I agree" / "I decline") and the `choice.current` line. Plan 11 rebuilds that page. contestant-terms-tracking passed in analytics-default-standalone.

## Requirement status

- **PRIV-06 ticked.** All of its conditions hold:
  - the voter prompt is explicit Article 9 consent with the one research purpose;
  - it names the controller, processor, retention and withdrawal;
  - agree and refuse are equal (unit class test, E2E box and style test);
  - its text is built from the live configuration;
  - it is browser-tested.
- **PRIV-07 open.** The voter page is done; the Contestant and Admin pages come in 211-11 and 211-12.
- **PRIV-08 open.** The voter texts show the retention period; tick it when the other two apps' texts do.

## Known Stubs

None.

## Threat Flags

None.
- **T-211-31:** text interpolation only, a unit test with a `<script>` param, and a grep.
- **T-211-32:** an identical-class unit test, the equal box and style E2E test, live text, and an anonymity check.
- **T-211-33:** layout unit tests for a closed app, `access.voterApp` off and missing facts, plus perm-access-disable green.

## TDD Gate Compliance

- Task 1: `test(211-10)` `0e4cfe9c8` comes before `feat(211-10)` `569cc5d09`.
- Task 2: `test(211-10)` `e5b835eac` comes before `feat(211-10)` `9bdb9e90d`.
- Task 3 is type auto: its new E2E test was seen red on the Task 1 app state, then green.

## Deferred

- `yarn format:check` warns on `apps/docs/.../configuration/analytics/+page.md`. It predates this plan (211-08) and is logged in `deferred-items.md`.

## Self-Check: PASSED
