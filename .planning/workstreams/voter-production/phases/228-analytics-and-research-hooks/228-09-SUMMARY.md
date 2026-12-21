---
phase: 228-analytics-and-research-hooks
plan: 09
subsystem: frontend (voters' privacy page, i18n)
tags: [privacy, analytics, research, i18n, a11y]
requires: ["228-07"]
provides:
  - "privacy page lines for an active test condition and a held trackingId (D-11)"
  - "privacy.analytics.testCondition / privacy.analytics.trackingId in seven catalogues"
affects: ["228-12 (E2E can assert voter-privacy-test-condition / voter-privacy-tracking-id)"]
tech-stack:
  added: []
  patterns: ["reactive handle read as ctx.research.X, never destructured"]
key-files:
  created: []
  modified:
    - apps/frontend/src/routes/(voters)/privacy/+page.svelte
    - apps/frontend/src/routes/(voters)/privacy/page.svelte.test.ts
    - apps/frontend/messages/{en,fi,sv,da,et,fr,lb}/privacy.json
    - apps/frontend/src/lib/types/generated/translationKey.ts
decisions:
  - "The research lines show whether or not the analytics provider is active; the provider paragraphs (usage events, survey notice, pageviews, GPC) stay gated by projection.active"
metrics:
  completed: 2026-12-21
  tasks: 2
  files: 10
---

# Phase 228 Plan 09: Privacy Notice for the Research Hooks Summary

The voters' privacy page shows `privacy.analytics.testCondition` (test id `voter-privacy-test-condition`) exactly when `ctx.research.testCondition !== undefined` and `privacy.analytics.trackingId` (test id `voter-privacy-tracking-id`) exactly when `ctx.research.holdsTrackingId`, independently of the analytics policy. The Analytics heading renders when the provider is active or either line shows; with neither the markup is as before. Both texts exist in all seven catalogues and the key union is regenerated.

## Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 2 | Seven catalogues and the key union | 620481340 | messages/*/privacy.json, translationKey.ts |
| 1 | The two lines on the privacy page | 941131236 | +page.svelte, page.svelte.test.ts |

Task 2 was committed first: the page's `t('privacy.analytics.trackingId')` fails `check` until the key union holds the new keys, so page-first would have left a commit with a red `check`.

## Behaviour

- `showResearchNotice = ctx.research.testCondition !== undefined || ctx.research.holdsTrackingId` (direct `ctx.research` reads, comment in the file's existing handle style).
- Inside the section: usage-events text and survey notice (both now also `policy.projection.active &&`), then the condition line, the trackingId line, then pageviews and GPC (inside `policy.projection.active`).
- Docblock `### Analytics` names `ctx.research` and the two lines.
- en texts as the plan gave them; the condition line is conditional ("goes with any usage data this application sends"), the trackingId line states it goes on events that reveal answers.

## Verification

- RED: 6 of the 7 new table cases failed before the page change (the "neither, provider active" case passes both ways by design); the "no heading" control and axe case were green as controls.
- GREEN: `page.svelte.test.ts` 25 (+9: 7 table cases, the no-heading case, the axe case with both lines). Existing cases unchanged.
- `vitest run src/lib/i18n "src/routes/(voters)/privacy"`: 3636 pass. `yarn assert:i18n-catalog-namespaces`: 0 violations (1457 keys). `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. ESLint and Prettier clean. 7/7 catalogues hold both keys.

## E2E

No E2E run, delta 0.

## Translations: native review needed

en is the plan's text; fi and sv written carefully in each catalogue's existing voice. **da, et, fr and lb are best-effort translations and need native review** (`privacy.analytics.testCondition`, `privacy.analytics.trackingId`).

## Deviations from Plan

- Commit order swapped (catalogues before the page) so that no commit has a red `check`; see Tasks.
- The test's fake context also gained `box.active` (projection active) to cover the "provider inactive" cases; reset in `afterEach`.

## Notes for later plans

- Plan 12 (E2E): on `/privacy`, `voter-privacy-tracking-id` appears only after hydration (first `applyResearchParams`); `voter-privacy-test-condition` is in the SSR HTML only when the condition is named in that page's own URL.
- Plan 13: the voter privacy route's markup is unchanged without research state, so existing privacy specs should be unaffected.

## Self-Check: PASSED
