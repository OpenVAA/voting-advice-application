---
phase: 211-privacy-compliance-consent-pageview-and-retention
plan: 09
subsystem: analytics
tags: [privacy, analytics, consent, tracking, e2e]
requires:
  - phase: 211-07
    provides: sends only while maySendEvents; refreshView; expectNoRelayRequest
provides:
  - "ConsentPreferenceKey = 'dataCollection' | 'contestantConsent' | 'adminConsent'; consentPreferenceKey(routeId) undefined outside the three apps"
  - "SendPolicyInput { app, appOpen }; maySendEvents needs a route inside an app and that app open; shouldShowAdminPrompt"
  - "trackingService appOpen = app !== 'voter' || (access.voterApp !== false && access.underMaintenance !== true)"
  - "appContext drops the stored contestantDataConsent at construction (browser), never copied; setDataConsent writes nothing outside the apps"
  - "DataConsent renders nothing outside the three apps"
  - "relayCapture.seedStoredPreferences(context, data)"
affects: [211-10, 211-11, 211-12, 211-13]
tech-stack:
  added: []
  patterns:
    - "Per-app consent: the route's app picks the stored member; no fallback to another app's choice"
key-files:
  created: []
  modified:
    - apps/frontend/src/lib/contexts/app/userPreferences.type.ts
    - apps/frontend/src/lib/contexts/app/appContext.type.ts
    - apps/frontend/src/lib/contexts/app/appContext.svelte.ts
    - apps/frontend/src/lib/contexts/app/tracking/sendPolicy.ts
    - apps/frontend/src/lib/contexts/app/tracking/trackingService.svelte.ts
    - apps/frontend/src/lib/dynamic-components/dataConsent/DataConsent.svelte
    - apps/frontend/src/lib/contestant/gates/TermsOfUseGate.svelte
    - apps/frontend/src/routes/contestant/privacy/+page.svelte
    - tests/tests/utils/privacyAllowlists.ts
    - tests/tests/fixtures/shared/relayCapture.fixture.ts
    - tests/tests/specs/voter/analytics-privacy.spec.ts
    - tests/tests/specs/perm/perm-access-disable.spec.ts
    - tests/tests/specs/contestant/contestant-terms-tracking.spec.ts
    - tests/tests/specs/voter/voter-prefs-tracking.spec.ts
    - tests/playwright.config.ts
key-decisions:
  - "Only the voter app closes (access.voterApp off or underMaintenance), the same rule as the server's voter-open lookup (211-04)"
  - "shouldShowVoterPrompt now needs app 'voter' and appOpen, and still honours an optional voterAppAccessible so (voters)/+layout.svelte (plan 10's file) compiles unchanged"
  - "The legacy contestantDataConsent member is removed with set() on the persisted handle, in the browser only; requireUserDataVersion is not bumped (voter answers kept)"
  - "PRIV-05 ticked (server half 211-04, client half here); PRIV-03 and PRIV-04 stay open until the opt-in UIs of 211-11 and 211-12"
requirements-completed: [PRIV-05]
duration: ~55 min
completed: 2026-11-30
---

# Phase 211 Plan 09: Each app's own consent, and a silent closed voter app Summary

**The voter app, the Contestant App and the Admin App now each read and write their own stored choice (`dataCollection`, `contestantConsent`, `adminConsent`). A route outside the three apps has no choice and sends nothing. A closed voter app sends nothing even with a stored grant. A choice stored under the old opt-out key `contestantDataConsent` is never read and is removed from the device.**

## Tasks

| Task | Name | Commits |
| ---- | ---- | ------- |
| 3 (red half first) | E2E: a voter grant reaches no other app; a closed voter app sends nothing; the old key is dropped | `303f6b78b` |
| 1 | Per-app keys, app openness in the policy, legacy-key cleanup | `559fa8188` (test, red), `9c3484d27` (feat) |
| 2 | Existing consent controls and the allowlist on the new keys | `a9a12864d` |
| — | Root-layout tracking test on a voter route (deviation 1) | `2aea9fddb` |

The plan asks for the new E2E tests to be seen red on the tree before Task 1. I did not use `git stash`. Instead, the Task 1 working-tree diff was saved as a patch file in the scratchpad, and the affected files were restored one by one with `git checkout -- <file>`. Then the spec commit landed, the red runs were made, and the patch was re-applied with `git apply`.

## What changed

- **`userPreferences.type.ts`:** the members are `dataCollection` (voter app only), `contestantConsent` and `adminConsent`. `contestantDataConsent` is gone. `ConsentPreferenceKey` is the union of the three.
- **`sendPolicy.ts`:**
  - `consentPreferenceKey` maps `appOfRoute` to the app's member. It returns `undefined` for `null`, `undefined`, `/auth/confirm`, `/api/usage` and any other route outside the apps.
  - `SendPolicyInput` gains `app` and `appOpen`. `maySendEvents` requires `app !== undefined && appOpen`, so `mayFillVisitId` is false while the voter app is closed.
  - New `shouldShowAdminPrompt`: app `admin`, relay usable, `trackEvents` on, gated mode, no choice made yet.
  - `shouldShowVoterPrompt` requires app `voter` and `appOpen`.
  - The module TSDoc states the per-app rule.
- **`trackingService.svelte.ts`:** the `#policyValue` `$derived.by` computes `app`, `appOpen` (voter: `access.voterApp !== false && access.underMaintenance !== true`; other apps: always open) and the consent of the route's own key. Every read goes through `.current`.
- **`appContext.svelte.ts`:**
  - In the browser, at construction, `#dropLegacyContestantChoice()` writes the preferences back without `contestantDataConsent` and copies it nowhere. Its TSDoc gives the reason: an opt-out box is not consent.
  - `setDataConsent` writes the route's own key, or nothing outside the apps. It still resets the buffer and refreshes the view.
- **`DataConsent.svelte`:** `key = $derived(consentPreferenceKey(page.route.id))`, with the choice read from that key. The component renders nothing when `key` is undefined.
- **`TermsOfUseGate.svelte` and the Contestant privacy page:** docblocks now name `contestantConsent`. Behaviour is unchanged; plan 11 changes the box.
- **`privacyAllowlists.ts`:** `ALLOWED_PREFERENCE_MEMBERS` is `dataCollection`, `contestantConsent`, `adminConsent`, `feedback`, `survey`.
- **`relayCapture.fixture.ts`:** `seedStoredPreferences(context, data)` writes the versioned `{ version, data }` envelope, using `staticSettings.appVersion.version`, through an init script. It writes only while the key is absent.

## Verification

### Unit tests and checks

- Task 1's new unit cases were seen failing first: 1069 failures across sendPolicy (missing `shouldShowAdminPrompt`), trackingService and appContext.dataConsent. They pass after the feat commit: 1188 in `src/lib/contexts/app`.
- After Task 2: `yarn workspace @openvaa/frontend check` reports 0 errors and 0 warnings. `yarn test:unit` passes (27/27 tasks). `yarn lint:check` exits 0. `yarn build` passes (14/14).
- Acceptance greps:
  - `rg contestantDataConsent apps/frontend/src --glob '!**/*.test.ts'` matches only the legacy-cleanup TSDoc and constant in `appContext.svelte.ts`.
  - The same search over `dynamic-components`, `contestant`, `routes` and `tests/tests/utils` prints nothing.
  - `'adminConsent'` is in `userPreferences.type.ts`, and `adminConsent` is in `privacyAllowlists.ts`.

### E2E

Every run used `flock -o tests/e2e-runs/.stack-run.lock`, `--no-watch` and `--no-db-reset`. Every run had 0 preflight failures, no void marker and `restore: ok`.

**Red runs,** on `303f6b78b` (spec commit, no Task 1 or 2):

| Project | Run dir | Result |
| ------- | ------- | ------ |
| analytics-default-standalone | `tests/e2e-runs/211-09-red-analytics-default-standalone` | exit 1, 3 failed, 3 did not run, 25 passed. Each failure has the intended cause: SC4 captured `/admin/login: view` under the voter grant; the legacy test saw `/contestant/login: view` and `/contestant/privacy: view` sent under `contestantDataConsent`; terms-tracking read `undefined` from `contestantConsent`. |
| perm-access-disable | `tests/e2e-runs/211-09-red-perm-access-disable` | exit 1, 1 failed, 1 did not run (the serial control), 264 passed. SC5 captured `/(voters): view, maintenance_shown` from the closed voter app. |

**Green runs:**

| Project | Run dir | Result | `--list` count | Delta from this plan |
| ------- | ------- | ------ | -------------- | -------------------- |
| analytics-default-standalone (`PLAYWRIGHT_ANALYTICS_STANDALONE=1`) | `tests/e2e-runs/211-09-analytics-default-standalone` | exit 0, 31 passed | 31 (29 after 211-08) | **+2** |
| perm-access-disable | `tests/e2e-runs/211-09-perm-access-disable` | exit 0, 266 passed (chain included) | 5 with `--no-deps` (3 before) | **+2** |
| contestant-terms-gate-phone | `tests/e2e-runs/211-09-contestant-terms-gate-phone` | exit 0, 6 passed (setup and teardown included) | 2 with `--no-deps` | 0 |
| admin-account-flows | `tests/e2e-runs/211-09-admin-account-flows` | exit 0, 27 passed | 25 with `--no-deps` | 0 |

The full-run project `voter-prefs-tracking` runs the same analytics spec files, so it also gains **+2** (27 → 29 with `--no-deps`). The phase-end full run (211-13) covers it.

**New title pins:**
- analytics-privacy:
  - "each app's own consent choice › the Admin App and the Contestant App do not inherit the voter app choice: no relay request after a voter grant"
  - "each app's own consent choice › a grant stored under the old contestantDataConsent key is not consent: nothing is sent and the member is removed"
- perm-access-disable:
  - "voterApp disabled with trackEvents on and a stored voter grant: no consent prompt and no relay request"
  - "voterApp open with the same seed (control): the voter app sends a view"

No existing titles were renamed. The perm spec's afterAll now also restores `analytics.trackEvents: false`, the template's base value.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The root-layout tracking test depended on a route left over by an earlier case**
- **Found during:** plan-close `yarn test:unit`. 5 failures in `routes/layout.tracking.svelte.test.ts`.
- **Issue:** the test builds a real tracking service with no `routeId` and no `access`. With per-app consent, a service with no route sends nothing. The mocked `page` is not reactive, so the first case, mounted while the route was still `null`, never registered its listeners.
- **Fix:** the service reads the mocked `page.route.id` and gets `access.voterApp: true`. Each case starts on the front page, as a hydrated document does.
- **Commit:** `2aea9fddb`

**2. [Rule 3 - Blocking] Other fixtures that build a `SendPolicyInput` or a tracking service**
- `TermsOfUse.svelte.test.ts` and `TermsOfUseGate.svelte.test.ts` gained `app: 'contestant', appOpen: true`.
- `survey.svelte.test.ts` gained a voter route and `access`.
- `appContext.spread.svelte.test.ts` mocks a voter route so `setDataConsent` has a key to write.
- None of these files is in the plan's list. Commit `9c3484d27`.

**3. Added `seedStoredPreferences` to `relayCapture.fixture.ts` (not in the file list).** Both new E2E seeds (the legacy key and the voter grant) use it, next to `PREFS_KEY`. The `voter-prefs-tracking` comment in `tests/playwright.config.ts` now mentions the per-app tests (`303f6b78b`).

**Note:** the first root `yarn test:unit` run reported `@openvaa/dev-seed#test:unit` failed. Its output was cut off. The package passed on its own (1145/1145) and in both later root runs. It is untouched by this plan, and I did not find the cause. If it recurs, it needs a look.

## Notes for later plans

- **Plan 10:** `(voters)/+layout.svelte` still passes `voterAppAccessible`. `shouldShowVoterPrompt` already checks `appOpen`, so the extra member can be dropped there.
- **Plan 11:** the terms box still writes `contestantConsent` as an opt-out (`granted` when unticked). PRIV-03 stays open until the unticked opt-in lands. The old key is already dropped.
- **Plan 12:** `shouldShowAdminPrompt` is ready. Until the Admin prompt exists, the Admin App sends nothing in gated mode, because nothing writes `adminConsent` there except a `DataConsent` on an Admin route. PRIV-04 stays open until then.

## Known Stubs

None.

## Threat Flags

None. T-211-27, T-211-28 and T-211-29 are mitigated as planned, with the unit tests and E2E tests above. T-211-30 is accepted.

## Self-Check: PASSED

- Commits `303f6b78b`, `559fa8188`, `9c3484d27`, `a9a12864d` and `2aea9fddb` are in `git log`.
- The red and green run directories listed above exist under `tests/e2e-runs/`.
