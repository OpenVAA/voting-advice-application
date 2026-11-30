---
phase: 211-privacy-compliance-consent-pageview-and-retention
plan: 06
subsystem: analytics
tags: [privacy, analytics, notice, i18n, consent, overrides]
requires:
  - "211-01: AnalyticsNoticeFacts, AnalyticsProjection.notice, PAGEVIEW_TIME_WINDOW_MS"
provides:
  - "lib/analytics/notice: buildConsentPrompt, buildPrivacySections, noticeConfigOf, NOTICE_KEYS, NoticeKey, NoticeConfig, NoticePart, NoticeSection, NoticeSurvey"
  - "notice.fixtures.ts: allNoticeConfigs (576), fixtureFacts, describeConfig"
  - "privacy.notice subtree (51 keys) in da, en, et, fi, fr, lb, sv"
  - "PROTECTED_OVERRIDE_PREFIXES in lib/i18n/overrides.ts"
affects: [211-10, 211-11, 211-12, 211-13, 206]
tech-stack:
  added: []
  patterns:
    - "Notice texts are ordered translation-key parts chosen by a pure function of the live configuration; components render them with t(part.key, part.params) as text"
    - "Locale tests render through the compiled Paraglide index imported by file path, and check each locale's own catalogue because a compiled message falls back to the base locale"
key-files:
  created:
    - apps/frontend/src/lib/analytics/notice/notice.type.ts
    - apps/frontend/src/lib/analytics/notice/buildNotice.ts
    - apps/frontend/src/lib/analytics/notice/index.ts
    - apps/frontend/src/lib/analytics/notice/notice.fixtures.ts
    - apps/frontend/src/lib/analytics/notice/notice.test.ts
    - apps/frontend/src/lib/analytics/notice/notice.locales.test.ts
  modified:
    - apps/frontend/messages/{da,en,et,fi,fr,lb,sv}/privacy.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
    - apps/frontend/src/lib/i18n/overrides.ts
    - apps/frontend/src/lib/i18n/tests/overrides.test.ts
    - apps/frontend/src/lib/i18n/README.md
decisions:
  - "Privacy sections: analytics (inactive or voterClosed only), pageview, events, controller (controller + retention), processors, hosting (always). Without facts or a provider: inactive + hosting. Closed voter app: voterClosed + hosting."
  - "Contestant and Admin opt-ins use basis.consent (Art. 6(1)(a)) and purpose.improvement; the voter uses basis.explicitConsent (Art. 9(2)(a)) and purpose.research only (A2)."
  - "Free mode states legitimate interests (Art. 6(1)(f)) with GPC as the objection for its events, drafted for the legal reviewer; free-mode lawfulness is already a PRIV-09 question."
  - "The pageview count is described with basis.legitimateInterest and pageview.gpc in every collecting configuration, including trackEvents off."
  - "Retention and the pageview window use inlang number variants (days=1 / hours=1), so no locale prints '1 days'."
  - "Each locale's privacy-page references use that locale's existing page title (Yksityisyys, Integritet, Privatliv, Privaatsus, Confidentialité, Dateschutz) and its existing app names; lb keeps the formal Dir/Är of its catalogue."
metrics:
  duration: "~35 min"
  completed: 2026-11-30
---

# Phase 211 Plan 06: Notice model from the live configuration Summary

A pure notice model now turns the live analytics configuration into ordered translation-key parts for the consent prompts and the privacy pages of the three apps. Its 51 strings exist in all seven locales with no anonymity claim, every configuration is rendered in every locale through the compiled catalogue, and a deployment's translation overrides can no longer replace any `privacy.notice.` text.

## Tasks

| Task | Name | Commits | Files |
| ---- | ---- | ------- | ----- |
| 1 | Notice model and every-combination invariants test (TDD) | 0cd3a1efa (RED), 6f020b252 (GREEN) | notice.type.ts, buildNotice.ts, index.ts, notice.fixtures.ts, notice.test.ts |
| 2 | Strings in seven locales, key union, locale-by-combination test | 5a8bb8c2b | 7 × privacy.json, translationKey.ts, notice.locales.test.ts |
| 3 | Refuse overrides of the notice texts (TDD) | 7f4d7fdfd (RED), e40cec2a8 (GREEN) | overrides.ts, overrides.test.ts, i18n/README.md |

## What was built

- **`buildConsentPrompt(config)`** returns `undefined` when there is no active provider, no notice facts, `trackEvents` is off, the mode is `free`, or the voter app is closed.
  - **Voter order:** title, `prompt.voter.collected` (political opinions), `purpose.research`, `basis.explicitConsent`, `linking.withinVisit` or `linking.none`, `survey.visitId` (only when the mode is `memory` and the link template carries the id), then controller `{name, contact}`, processor, retention `{days}`, refusal, withdrawal and `scope.perBrowser`.
  - **Contestant and Admin order:** title, `usageData`, `purpose.improvement`, `basis.consent`, then the same six closing parts.
- **`buildPrivacySections(config)`** behaves as follows:
  - **No collection:** with facts absent, or no active provider, the sections are `inactive` and hosting. A closed voter app gives `voterClosed` and hosting.
  - **Otherwise, five sections:**
    - pageview: `pageview.counted {hours: 1}`, `basis.legitimateInterest` and `pageview.gpc`;
    - events;
    - controller and retention;
    - processor;
    - hosting.
  - **Events section:** with `trackEvents` off it holds only `eventsOff`. In gated mode it holds the consented-events text, the purpose, the basis, linking and survey (voter only), refusal, withdrawal and scope. In free mode it holds the free-collection text, the purpose, linking with `freeAnswersUnlinked` (voter), `basis.legitimateInterest` and `free.gpc`.
- **`noticeConfigOf({ app, projection, trackEvents, appOpen, surveyLinkShown, surveyLinkTemplate })`** derives `survey` (`off`/`on`/`onWithVisitId`) with `linkTemplateCarriesVisitId`. It takes `facts` from `projection.notice`.
- **`NOTICE_KEYS`** is a closed list of 51 keys, typed `satisfies ReadonlyArray<TranslationKey>`. It includes the keys fixed by name for plans 10–12: the three prompt titles, `prompt.{contestant,admin}.usageData`, `page.title`, `page.link`, `optIn.label`, `choice.accept`/`decline` and `choice.current.{granted,denied,none}`.
- **`setOverrides`** drops every key under `PROTECTED_OVERRIDE_PREFIXES` (`['privacy.notice.']`) and logs only the count, at debug level.

## Verification

- **Unit tests:**
  - `notice.test.ts`: 1745 tests. It covers 576 configurations (288 with facts, 288 without) for both builders, the per-browser-scope rule, the four processors and the named cases (trackEvents off, voter app closed, contestant and admin prompts). It also checks that absent facts give the same output as an inactive provider, that no retired key is used, and that every key the builders emit is in `NOTICE_KEYS`.
  - `notice.locales.test.ts`: 4390 tests. Each of the 51 keys is checked in each of the 7 locales: it is present in that locale's own `privacy.json`, it renders without its key or a `{` and without an anonymity stem, and in a non-base locale it differs from the English rendering. Each of the 576 configurations is checked in each of the 7 locales: no part renders as its key or keeps a `{`, no part has an anonymity stem when data is linked, and the controller name, contact and retention number appear in the prompt and on the collecting pages.
  - `translations.test.ts` and `compiledMessages.test.ts` pass, so parity, the generated union and the no-English-copies rule hold.
  - `yarn test:unit` is green repo-wide: frontend has 15 202 passed and 33 skipped.
- **Static checks:** `yarn workspace @openvaa/frontend check` gives 0 errors and 0 warnings. `yarn lint:check` exits 0, `yarn format:check` is clean and `yarn build` exits 0.
- **RED gates:**
  - Task 1's test failed first because the module did not exist.
  - Task 2's locale test failed against the stale compiled index (4389 failed) before `paraglide:compile`.
  - Task 3's two tests failed before the implementation.
- **Negative controls** (all recorded, then reverted):
  1. I changed en `privacy.notice.linking.none` to "…collected anonymously…" and recompiled. `notice.locales.test.ts` went red with 4 failures: the key test and the three voter-prompt configurations with `visitIdMode: none`.
  2. I deleted `privacy.notice.refusal` from `lb` and recompiled. The first version of the test stayed **green**, because Paraglide falls back to the base locale for a missing key. I added the per-locale catalogue check and the "differs from base" check. The rerun went red (`lb privacy.notice.refusal`), and green again once the key was restored.
  3. I replaced the prefix check in `setOverrides` with `if (false)`. Both override tests went red, and green again once the check was restored.
- **Targeted E2E:** `tests/e2e-runs/211-06-voter-journey`, `--project voter-journey`, run under `flock -o tests/e2e-runs/.stack-run.lock`. It exited 0 with 4 passed (setup, 2 specs, teardown) and no void marker; the preflight passed and the stack restore was ok. No spec under `tests/tests/specs` references `translationOverrides`, so no other project applies.
- **Count delta:** voter-journey on this branch has 2 spec tests (`playwright test --list`), and this plan adds and changes no spec, so the delta is 0. Title pins: "voter journey > full voter journey end-to-end" and "number-scale boundary matching > all-min ranks POLAR_MIN above POLAR_MAX; …".

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug in test design] The locale test could not see a missing locale key**
- **Found during:** Task 2, negative control 2.
- **Issue:** A compiled Paraglide message falls back to the base locale, so a key deleted from `lb` still rendered (in English), and the test stayed green.
- **Fix:** I added a check on each locale's own `privacy.json` for each `NOTICE_KEYS` entry, and a check that non-base renderings differ from the English ones.
- **Commit:** 5a8bb8c2b.

**2. [Rule 3 - Shared fixture] `notice.fixtures.ts` added**
- Both test files need the same 576-configuration enumeration, so it lives in one fixture module (like `events.fixtures.ts`).
- **Commit:** 0cd3a1efa.

**3. API shape: `setOverrides(locale, overrides)`**
- The plan's behaviour example used `setOverrides({ en: {...} })`, but the real signature is `(locale, overrides)`. The tests use the real one.
- The `t()` assertion lives in `overrides.test.ts` with a `vi.mock` of `$lib/paraglide/messages`.

**4. Key names beyond the plan's list**
- The plan left the rest of the list to me. I added `events.{voter,contestant,admin}` (consented-events text for the privacy page), `free.{voter,contestant,admin}` and `free.gpc`, `eventsOff`, `basis.consent` (Art. 6(1)(a) for the Contestant and Admin opt-ins) and six `heading.*` keys.

### Notes for later plans

- Plans 10–12 render parts as text (`{t(part.key, part.params)}`), never `{@html}` (T-211-20).
- `choice.current.*` are plain sentences with no date parameter. The old `privacy.dataConsentIntro.{granted,denied}` carry a date; plan 10 decides whether the date is still shown.
- The superseded keys (`privacy.analytics.*`, `privacy.usageData.*`, `dynamic.privacy.dataConsentIntro.popup`, `common.privacy.dataCollection.content`) are untouched. Plan 13 retires them.
- Text points for the legal reviewer (PRIV-09):
  - the legal-basis sentences: Art. 9(2)(a) for voters, 6(1)(a) for the Contestant and Admin opt-ins, and 6(1)(f) for the pageview count and free-mode events;
  - the statement that data sent before withdrawal is deleted at the end of the retention period;
  - the CloudFront edge wording (United States, Israel);
  - the free-mode basis.
- fi, sv and en need native review in Phase 206 (I18N-10). da, et, fr and lb are careful drafts.

## Requirement status

PRIV-06, PRIV-07 and PRIV-08 stay unticked. This plan delivers their content layer: the model, the strings, the every-combination tests and the override guard. The prompts with equal prominence (PRIV-06) and the privacy pages in all three apps that show the retention period (PRIV-07, PRIV-08) are rendered by plans 10–12. Tick them then.

## TDD Gate Compliance

- Task 1: `test(211-06)` 0cd3a1efa comes before `feat(211-06)` 6f020b252.
- Task 3: `test(211-06)` 7f4d7fdfd comes before `feat(211-06)` e40cec2a8.
- Task 2 has no separate test commit. Its locale test was written before the catalogue was compiled and seen red then, and it was committed together with the strings.

## Known Stubs

None. The builders are not yet called by any component; plans 10–12 wire them, by design.

## Threat Flags

None. T-211-19 is mitigated by `PROTECTED_OVERRIDE_PREFIXES` and its negative control. T-211-21 is mitigated by the every-combination test across 7 locales and the anonymity-stem check. T-211-20 is mitigated because params are plain strings and rendering is left to plans 10–12 as text.

## Self-Check: PASSED

- Files: the six files under `lib/analytics/notice/` exist, `privacy.notice` is present in all 7 `privacy.json` files, and `PROTECTED_OVERRIDE_PREFIXES` is in overrides.ts.
- Commits 0cd3a1efa, 6f020b252, 5a8bb8c2b, 7f4d7fdfd and e40cec2a8 are in `git log`.
