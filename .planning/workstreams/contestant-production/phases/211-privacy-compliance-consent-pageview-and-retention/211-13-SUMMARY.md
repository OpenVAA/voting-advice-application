---
phase: 211-privacy-compliance-consent-pageview-and-retention
plan: 13
subsystem: analytics
tags: [privacy, i18n, docs, operator-checklist, e2e-full-run]
requires:
  - "211-06: privacy.notice.* keys and the notice builder (the texts that replace the retired ones)"
  - "211-10, 211-11, 211-12: no production source reads the retired keys"
provides:
  - "The seven catalogues without privacy.analytics.*, privacy.dataCollection.*, privacy.dataConsentIntro.*, privacy.dataConsentLabel.*, privacy.trackingOptOut.*, privacy.usageData.*, common.privacy.* and dynamic.privacy.dataConsentIntro.*"
  - "Developers' analytics guide on the shipped model (server page-load count, per-app consent, the notice, three notice variables, retention matching)"
  - "Publishers' app-settings and data pages on the shipped model"
  - "Regenerated component and route docs (ConsentNotice, UsageDataOptIn; TrackingOptOut removed; /admin/privacy in the route map)"
  - "211-OPERATOR-CHECKLIST.md for PRIV-09"
  - "The phase-end full-suite run: 211-13-full, 762/762 passed"
affects: [phase-198, phase-204, phase-206]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/contestant-production/phases/211-privacy-compliance-consent-pageview-and-retention/211-OPERATOR-CHECKLIST.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/dataConsent/ConsentNotice/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/contestant/components/termsOfUse/UsageDataOptIn/+page.md
  modified:
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/{privacy,common,dynamic}.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - apps/docs/src/routes/(content)/developers-guide/configuration/analytics/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/preparing/what-data-should-be-collected/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/ (regenerated)
    - apps/docs/src/routes/(content)/developers-guide/frontend/routing/generated/+page.md
    - packages/app-shared/src/data/schemas/storedSettings.schema.ts
    - packages/app-shared/src/settings/dynamicSettings.type.ts
    - .planning/workstreams/contestant-production/REQUIREMENTS.md
  deleted:
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/contestant/components/termsOfUse/TrackingOptOut/+page.md
key-decisions:
  - "PRIV-06 reworded to 'explicit Article 9 consent for one research purpose (operator answer A2, 2026-11-30)'. The source is CONTEXT § Operator answers A2, which supersedes the two-purpose split first proposed in RESEARCH."
  - "privacy.dataConsentInfoButton, privacy.cookies.*, privacy.title and dynamic.privacy.content/heroEmoji stay: production source still reads them."
  - "The cookies text in all seven locales pointed to an 'Analytics' section that no longer exists. It now points to the notice's usage-data section, under that section's own heading in each locale."
  - "PRIV-09 stays open. It is operator paperwork, and the checklist is its instrument."
requirements-completed: [PRIV-06, PRIV-07, PRIV-08]
duration: ~115 min (about 45 of it E2E)
completed: 2026-11-30
---

# Phase 211 Plan 13: Retire old texts, docs, operator checklist, phase-end full run Summary

**The texts that promised anonymity are gone from all seven locales, and nothing in production source references them. The developers' and publishers' docs describe the shipped model:**
- **the server counts page loads, to the hour, with GPC honoured;**
- **each app asks its own opt-in;**
- **the notice is built from the live configuration;**
- **three notice variables control analytics, which stays off while any of them is missing.**

**The operator has one PRIV-09 checklist. The phase-end full-suite run is green: 762 of 762 passed, exactly the expected count.**

## Tasks

| Task | Name | Commit |
| ---- | ---- | ------ |
| 1 | Retire the superseded consent texts from the seven catalogues | `996cc1c0d` |
| 2 | Docs and the operator's PRIV-09 checklist | `a3bcbc823` |
| 3 | The phase's full-suite E2E run | no code change; recorded here |

## What was done

### Task 1: retired keys

The following keys were removed in da, en, et, fi, fr, lb and sv:
- `privacy.analytics.*`: `content.free`, `content.gated`, `gpc`, `pageviews`, `survey` and `title`;
- `privacy.dataCollection.info`;
- `privacy.dataConsentIntro.*`: denied, granted and indetermined;
- `privacy.dataConsentLabel.*`;
- `privacy.trackingOptOut.label`;
- `privacy.usageData.*`, which held the Contestant terms' "By accepting the terms of use, you allow …" text;
- `common.privacy.dataCollection.*`, which removed `common.privacy` entirely;
- `dynamic.privacy.dataConsentIntro.popup`, the "completely anonymously … cannot be connected to you" prompt.

**Reference search:** `rg` over `apps/frontend/src`, `tests/tests`, `apps/docs` and `packages`, excluding only generated output (`paraglide`, `translationKey.ts`, `generated/` docs) and test files. Template-string prefixes (`` `privacy.${ ``, `` `common.${ ``, `` `dynamic.${ ``) were searched as well. The only template uses are `` common.${type}.plural/singular ``, which are unrelated.

**Negative assertions:** the test hits that remain are all negative assertions, and all are kept unchanged:
- `notice.test.ts` (`RETIRED_KEYS`, `privacy.analytics.` / `privacy.usageData.` prefixes);
- `TermsOfUse.svelte.test.ts`;
- `TermsOfUseGate.svelte.test.ts`;
- `DataConsent.svelte.test.ts`;
- `DataConsentPopup.svelte.test.ts`;
- `routes/(voters)/privacy/page.svelte.test.ts`.

The catalogues were rewritten with key order kept and then formatted with Prettier. `paraglide:compile` and `generate:translation-key-type` were run (19 union members removed).

### Task 2: docs

**Developers' analytics guide:**
- The configuration list now has the three notice variables. If one is missing or invalid, analytics is inactive, the server logs an error and still starts.
- `ANALYTICS_RETENTION_DAYS` must equal the PostHog project retention, or CloudWatch `log_retention_days` for the log provider.
- A new section, "The server pageview":
  - one count per page load (document request) by `serverPageviewHandle`, last in `sequence(...)`;
  - the count holds the app, route, locale and allowlisted params; no address, agent, duration or visit id;
  - counts are held for an hour and stamped with the hour's start;
  - nothing is counted while the provider is inactive, under GPC, or on a voter route while the voter app is closed;
  - the count is independent of `trackEvents`.
- A new section, "Consent and the privacy notice":
  - per-app keys `dataCollection` / `contestantConsent` / `adminConsent`;
  - accepting the terms is not consent;
  - the three prompts and the three privacy pages, with one-step withdrawal;
  - nothing is collected outside the apps or from a closed voter app;
  - GPC;
  - the texts are built from the live configuration and `privacy.notice.*` cannot be overridden.
- The content-blocker "lower bound" is now limited to the consented events.
- Checklist items rewritten: consent mode, `trackEvents`, the server pageview, retention, and "The notices" (replaces the old terms-of-use item that named the retired keys).
- The feedback-address item now says expired rows are deleted by the next feedback insert (211-02). It used to say "nothing deletes the row".
- The page is Prettier-clean, which closes the `deferred-items.md` entry.

**Developers' app settings:** `analytics.trackEvents` governs the consented events only, and each app asks first. The server count is independent of it. The table row was updated to match.

**Publishers' app settings (`trackEvents`):**
- The server counts page loads whatever the setting. The count holds no address, browser identification or duration, its time is to the hour, and GPC is honoured.
- When the setting is on, each of the three apps asks its own opt-in before any event.
- "anonymous" and the voter-only wording are gone.

**Publishers' "What data should be collected":**
- The server count is made from the page request, so content blockers do not reduce it. Nothing runs in the browser for it.
- There are three separate unticked opt-ins. Accepting the terms never ticks the Contestant box. No app reads another app's choice. Dismissing is a refusal, and withdrawal is on each privacy page.
- The voter's linked answers reveal political opinions and are collected only on explicit consent for research.
- The texts are built from the live configuration, and nothing is collected or counted while the voter app is closed.
- The `free` mode sentence is kept.
- "Lower bound" now applies only to the consented events. The link to the deployer's checklist is kept.

**Generated docs:** `generate:docs` (the docs workspace's full pipeline: component extraction, route map, move, navigation, link validation, format) was run.
- New pages: `ConsentNotice`, `UsageDataOptIn`.
- Removed: the `TrackingOptOut` page.
- Updated: `TermsOfUse`, `DataConsent`, `DataConsentInfoButton`, `DataConsentPopup`, `AdminNav`, and the route map (`admin/privacy/`).
- The same regeneration also picked up docblock drift from the base branch in `EmailEntry`, `ModalContainer`, `EmailSentScreen` and `ForgotPasswordScreen`. These pages now match their current source.

**REQUIREMENTS.md:** PRIV-06 now reads "explicit Article 9 consent for one research purpose (operator answer A2, 2026-11-30)". The rest of the line is unchanged.

**`211-OPERATOR-CHECKLIST.md`:** ten sections, each item a tick box with where to do it and what proves it:
1. PostHog: DPA, retention equal to `ANALYTICS_RETENTION_DAYS`, EU host.
2. CloudWatch `log_retention_days` for the log provider.
3. DPIA.
4. Transfer record: PostHog US access under the 2021 SCCs with C-703/25 P pending; AWS; CloudFront edges in the US and Israel.
5. Access-log check: verified in code (`logging_config`, `access_logs`, WAF sampling, diagnostics, `handleError`), and confirmed on the hosted account and in the ECS logs.
6. Environment values:
   - staging's three empty tfvars, with analytics off until they are filled;
   - the downstream `deploy-nuortenvaalikone` sync;
   - inert overrides of the retired keys.
7. Legal sign-off: the fi/sv/en `privacy.notice.*` texts per configuration (I18N-10 in Phase 206 waits for them), the legal bases, and the kept voter grants (A1).
8. Reviewer questions:
   - the Working Life Act and Admin consent (Q5);
   - the Finnish research exemption (Q7);
   - `free` mode under Art. 5(3);
   - CloudFront geo-restriction (Q9);
   - `public.feedback` `user_agent`/`url`;
   - consent per browser (A8);
   - residual rate-limit and `access_throttle` rows;
   - the Digital Omnibus.
9. Dashboards: page loads released hourly, a drop against the old client count.
10. Hand-off to Phases 198 and 204: keep `serverPageviewHandle` last; Phase 204's consent position and its notice text.

The checklist also has a behaviour note: the Admin prompt can open over a gate view, such as set-password, on the first protected page (211-12).

**Rule 1 fixes:** two stale comments in app-shared were rewritten to describe the present readers.
- `storedSettings.schema.ts` named `TermsOfUse.svelte`'s usage-data section as a reader of `trackEvents`. That section no longer exists.
- `dynamicSettings.type.ts` was reworded to match.

## Verification

### Unit tests, checks and gates

Every gate ran with no E2E in flight:
- `test:unit src/lib/i18n src/lib/analytics src/lib/dynamic-components/dataConsent src/lib/contestant src/routes/(voters)/privacy`: 49 files, 8961 tests passed. This covers translations.test.ts and compiledMessages, and the negative assertions still pass.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- `environmentReference.test.ts`: 22 passed.
- `yarn build`: 14/14 tasks.
- Root `yarn test:unit`: 27/27 tasks.
- `yarn lint:check`: exit 0.
- `yarn format:check`: exit 0.

### Acceptance greps

All passed:
- `rg "completely anonymously|cannot be connected to you|By accepting the terms of use, you allow" apps/frontend/messages/en`: nothing.
- `rg "dataConsentIntro|privacy\.analytics\.content|privacy\.usageData|trackingOptOut" apps/frontend/src` (excluding generated output and tests): nothing.
- `privacy.usageData` is absent in each of the seven `privacy.json` files.
- "anonymous page-view" is absent from the publishers' app-settings page.
- "lower bound" on the publishers' data page appears once, in the sentence about consented events. The page matches "Contestant", "Admin" and "political opinions".
- `ANALYTICS_RETENTION_DAYS` is on the analytics page, and no sentence there says the browser sends a pageview.
- `TrackingOptOut/+page.md` is gone, and the `ConsentNotice` and `UsageDataOptIn` pages exist.
- The checklist contains every required term: DPA, `ANALYTICS_RETENTION_DAYS`, DPIA, transfer record, `logging_config`, Working Life, research exemption, `5(3)`, geo-restrict, `user_agent`, Phase 204, `serverPageviewHandle`.
- PRIV-06 says "one research purpose" and no longer says "separate purposes".
- `tests/playwright.config.ts` is untouched by this plan: no timeout was raised and no retry was added.

### E2E: targeted runs

Every run used `flock -o tests/e2e-runs/.stack-run.lock`, `--no-db-reset` and `--no-watch`. Every run exited 0, with 0 preflight failures, no void marker and `restore: ok`.

The plan adds and rewrites no test, so no red run was due. The targeted runs cover the routes Task 1's text change serves: the voter privacy page (the cookies text) and the three apps' privacy pages and prompts.

| Project | Run dir | Result | Count delta of this plan |
| ------- | ------- | ------ | ------------------------ |
| a11y-smoke | `tests/e2e-runs/211-13-a11y-smoke` | exit 0, 20 passed (18 tests + setup/teardown) | 0 |
| analytics-default-standalone (`PLAYWRIGHT_ANALYTICS_STANDALONE=1`) | `tests/e2e-runs/211-13-analytics-default-standalone` | exit 0, 34 passed | 0 |

### E2E: the phase-end full run

**Full run green.**

- **Run dir:** `tests/e2e-runs/211-13-full`. It ran at HEAD `a3bcbc823` with a clean worktree and no `--project`. `E2E_SLOW_HOST=1` applied, and this branch carries the slow-host support (3 workers).
- **Exit:** 0, wrapper exit 0, preflight 1 success and 0 failures, no void marker, `restore: ok`.
- **Totals:** 762 tests, 762 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run, in 37.1 min.

**Expected total: 762.** The last complete full run is `review-fix-861-889-full3`: 758 passed, run at `6939fcae8` on branch `docs/review-decisions-861-889`. The branch base `planning/v2.18-contestant-production` (`a155d6fc6`) differs from that branch in three projects. These counts come from `playwright test --list` on a temporary worktree of `a155d6fc6`, removed afterwards:

| Project | full3 | base `a155d6fc6` | HEAD | Base-branch difference | Phase 211 deltas (summaries) |
| ------- | ----- | ---------------- | ---- | ---------------------- | ---------------------------- |
| admin-account-flows | 33 | 25 | 29 | −8 | +4 (211-12) |
| perm-access-disable | 2 | 3 | 5 | +1 | +2 (211-09) |
| voter-results-redraw | 6 | 5 | 5 | −1 | 0 |
| voter-prefs-tracking | 26 | 26 | 32 | 0 | +6 (211-07 +1, 211-09 +2, 211-10 +1, 211-12 +2) |
| every other project | — | — | — | 0 | 0 |

So the expected total is 758 − 8 + 12 = 762, and the run's 762 matches.

The `_probes` project (2 tests in `--list`) is excluded from a full run by `--grep-invert @probe`, as it was in full3.

**Title pins (all present and passed; the old titles are absent):**
- **voter-prefs-tracking, the five renamed titles of 211-11** in `contestant-terms-tracking.spec.ts`:
  - "the opt-in box is shown unticked, accessible and apart from the terms";
  - "ticking the box grants, and the Contestant views after accepting are sent";
  - "accepting with the box unticked stores no consent and sends nothing";
  - "a grant is withdrawn on the privacy page in one click, and nothing is sent after it";
  - "the unchecked opt-in box has a border of at least 3:1 contrast in the light and the dark theme".
  - None of the five old opt-out titles is in the run.
- **admin-account-flows, the four titles added by 211-12:**
  - "axe accessibility scan — admin-privacy" and its "(dark)" variant;
  - "menu: signed out, …";
  - "menu: signed in, …".
- **voter-prefs-tracking, the two Admin prompt titles added by 211-12** in `analytics-privacy.spec.ts`:
  - "the prompt opens on the first protected page, …";
  - "a grant through the prompt stores the Admin App choice alone, …".

**Phase 197 gate:** the ROADMAP's standing rule says every phase other than 196 and 197 closes only after PERF-05 (Phase 197) is green, and Phase 197 is not closed. This full run was green without any first-route-load timeout, so it is not blocked on Phase 197. Under the standing rule, the formal phase close (verification and the ROADMAP phase tick) still waits on Phase 197. This plan does not tick the phase.

## Deviations from Plan

### Auto-fixed issues

**1. [Rule 1 - Bug] The cookies text pointed to a removed section**
- **Found during:** Task 1.
- **Issue:** `privacy.cookies.content` ended "as described under Analytics" in every locale (Analyse, Analüütika, Analytiikka, Statistiques, Analysen, Analytics). The section that heading named was the `privacy.analytics.*` one retired here. The notice's section is headed `privacy.notice.heading.analytics/events`, "Usage data".
- **Fix:** each locale now names its own usage-data heading: Brugsdata, Usage data, Kasutusandmed, Käyttötiedot, Données d’utilisation, Notzungsdaten, Användningsdata.
- **Commit:** `996cc1c0d`.

**2. [Rule 1 - Bug] Stale statements in the docs and app-shared TSDoc**
- **Found during:** Task 2.
- **Issue:**
  - The analytics checklist said feedback rate-limit rows are never deleted, which stopped being true with 211-02.
  - A production server was said to refuse to start for any analytics variable, which is not true of the notice variables.
  - `storedSettings.schema.ts` named a `TermsOfUse` usage-data section as a reader of `trackEvents`.
- **Fix:** each statement now describes the present behaviour.
- **Commit:** `a3bcbc823`.

**3. [Plan detail] The full docs pipeline instead of `generate:component-docs` alone**
- **Issue:** `generate:component-docs` writes to `apps/docs/scripts/.temp/`. The site pages change only through `move-generated`, which `generate:docs` runs together with the route map, navigation, link validation and format.
- **Fix:** `generate:docs` was run. It also refreshed the route map (`/admin/privacy`) and four component pages whose docblocks had drifted on the base branch.
- **Commit:** `a3bcbc823`.

**4. [Session rule] The run lock**
- Every E2E run used `flock -o tests/e2e-runs/.stack-run.lock`, as in the earlier plans of the phase. The plan names `.stack.lock`, which dockerd holds.

## Requirement status

- **PRIV-06:** reworded to one research purpose (A2). It stays ticked.
- **PRIV-07 and PRIV-08:** already ticked by 211-12. This plan removed the last stale texts and documented retention.
- **PRIV-09:** stays **Pending**. It is the operator's work: DPA, retention, DPIA, transfer record, access-log confirmation and legal sign-off. `211-OPERATOR-CHECKLIST.md` is the instrument, and PRIV-09 is ticked when sections 1–7 of the checklist are done.

## Known Stubs

None.

## Threat Flags

None. Status of the plan's threats:
- **T-211-40** (mitigated): the keys are retired in all locales, the grep acceptance is clean, and inert overrides are noted in checklist §6.
- **T-211-41** (transfer): checklist §1–2.
- **T-211-42** (transfer): checklist §5.

## Self-Check: PASSED

- The files exist: `211-OPERATOR-CHECKLIST.md`, the `ConsentNotice` and `UsageDataOptIn` generated pages, and the analytics docs page.
- The `TrackingOptOut` page is gone.
- Commits `996cc1c0d` and `a3bcbc823` are in the history and on `origin/feat/privacy-compliance`.
- `tests/e2e-runs/211-13-full/results.json` shows 762 expected and 0 unexpected.
