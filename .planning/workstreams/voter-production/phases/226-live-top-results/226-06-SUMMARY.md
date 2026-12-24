---
phase: 226-live-top-results
plan: 06
subsystem: docs
tags: [docs, settings, neutrality, results-preview, skills]
requires: ["226-01", "226-02", "226-04"]
provides:
  - "Publishers' questions.resultsPreview bullet with member defaults, the neutrality trade-off and the no-Admin-App-control note"
  - "Six developers' table rows, one per questions.resultsPreview member"
  - "Voter-experience guide and features page no longer call live results unavailable; the guide links to app-settings#questions"
  - "Generated ResultsPreview component page and index entry"
  - "context-reactivity.md lists the preview accessors and functions"
affects: [226-07, 226-08]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - "apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/resultsPreview/ResultsPreview/+page.md"
  modified:
    - "apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md"
    - "apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md"
    - "apps/docs/src/routes/(content)/publishers-guide/preparing/the-voter-see-when-using/+page.md"
    - "apps/docs/src/routes/(content)/about/features/+page.md"
    - "apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/+page.md"
    - ".claude/skills/components/context-reactivity.md"
decisions:
  - "Generated pages were produced with generate:docs (generate:component-docs alone only writes scripts/.temp; the move step copies into the site)"
metrics:
  duration: ~10 min
  completed: 2026-12-20
  tasks: 2
  files: 7
---

# Phase 226 Plan 06: Live top results documentation Summary

Publishers' and developers' settings docs describe `questions.resultsPreview` with each member's default and the neutrality trade-off, the two pages that called live results unavailable now point to the setting, the `ResultsPreview` component page is generated, and the components skill lists the new voter context members.

## What was done

- Task 1 (`cc6b6d09e`): publishers' § `questions` gains a `resultsPreview` bullet between `questionsIntro` and `showCategoryTags`: one sub-bullet per member with its default (`numResults` at most 10, `minAnswers` never below `matching.minimumAnswers`, `contents: []` without percentages, `initiallyOpen` behaviour), the `results.sections` requirement, that a bad value turns the preview off, the early-open message, the session-long choice, then the anchoring/steering trade-off and "There is no Admin App control for this setting yet." The developers' table has six `questions.resultsPreview.*` rows sorted among the `questions.*` rows. The voter-experience guide drops "(not yet available)" and replaces the unavailability sentence with the setting, a link to `/publishers-guide/app-settings#questions` and the mapping of its recommendation to `initiallyOpen: false`. The features page drops "(not yet available in the application)".
- Task 2 (`50eb3d591`): `generate:docs` added the `ResultsPreview` page and its index entry (total 161 components) and rewrote nothing else; a second run produced no diff. `context-reactivity.md` § 1a names `getMatches`, `getMatchAnswerCount` and `setResultsPreviewOpen` as stable voter context functions, with the rule to call the first two inside `$derived.by` or the template; § 1b lists `resultsPreview` and `resultsPreviewOpen`.

## Verification

- `yarn workspace @openvaa/docs validate:links`: 0 findings.
- `yarn workspace @openvaa/docs check`: 0 errors, 0 warnings.
- `yarn format:check`: clean.
- Generator idempotence: a second `generate:docs` run left the tree unchanged.
- `grep -c "questions.resultsPreview"` on the developers' page: 6.

## Deviations from Plan

None in content. The plan named `generate:component-docs`, which only writes to `apps/docs/scripts/.temp`; `generate:docs` (generate, move, navigation, link validation, format) was run to put the page in the site.

## Self-Check: PASSED
