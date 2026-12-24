---
phase: 228-analytics-and-research-hooks
plan: 10
subsystem: docs, skills
tags: [docs, analytics, research, settings]
requires: ["228-02", "228-04", "228-05", "228-07", "228-08", "228-09"]
provides:
  - "developers' Research hooks section, amended privacy-mechanism bullets and checklist item"
  - "testConditions in the developers' and publishers' settings docs; {trackingId} on survey.linkTemplate"
  - "regenerated ResultsPreview component page with its tracking events"
  - "context-reactivity skill names research and applyResearchParams"
affects: ["228-13 (phase close: REQUIREMENTS/ROADMAP wording)"]
tech-stack:
  added: []
  patterns: []
key-files:
  created: []
  modified:
    - apps/docs/src/routes/(content)/developers-guide/configuration/analytics/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-settings/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/app-settings/+page.md
    - apps/docs/src/routes/(content)/publishers-guide/preparing/what-data-should-be-collected/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/resultsPreview/ResultsPreview/+page.md
    - .claude/skills/components/context-reactivity.md
decisions:
  - "The publishers' heading is ### `testConditions` (backticked like every other section of that page); its anchor is #testconditions"
metrics:
  completed: 2026-12-21
  tasks: 2
  files: 6
---

# Phase 228 Plan 10: Research Hooks and Preview Events Docs Summary

Deployers, publishers and developers can now find the research hooks. The developers' analytics page has a `### Research hooks` section under How it works, names the two batch fields in the envelope paragraph, states the trackingId exception in the Privacy mechanism bullets (which no longer claim that only the consent choice is kept in the browser or that sensitive events share no identifier without that exception), and gains a checklist item. The settings pages document `testConditions` and `{trackingId}`, the publishers' "what data" page gets a research-study note, the `ResultsPreview` page is regenerated with its four events, and the reactivity skill names `research` and `applyResearchParams`.

## Tasks

| Task | Name | Commit | Files |
|------|------|--------|-------|
| 1 | Developers' analytics and app-settings pages | d9ceded7c | analytics/+page.md, app-settings/+page.md |
| 2 | Publishers' settings page, generated component page, the reactivity skill | 1dfc87fec | publishers app-settings, what-data-should-be-collected, ResultsPreview generated page, context-reactivity.md (and a wording fix to the two developers' pages) |

## What the docs say (checked against the code)

- Parameters accepted on any page (root layout `afterNavigate`); keys `appContext-testCondition` / `appContext-trackingId` in `sessionStorage`, written only when a valid parameter arrives; a later valid one replaces; unknown name ignored and a kept one stays (D-12).
- URL condition applies in the SSR render; a kept condition after hydration (brief base-settings render on reload without the parameter).
- Batch fields only in a batch with a non-pageview event and only under the send policy; relay checks shape only (`[A-Za-z0-9_-]{1,64}`), 400 on a malformed field; stamped on every kept event but the pageview, never in attributes; log and PostHog keys `openvaa.testCondition` / `openvaa.trackingId`; never the PostHog `distinct_id`.
- trackingId on sensitive events in `free` mode and sent in visit-id mode `none` (approved exceptions); survey fills `{trackingId}` whenever one is held, `{sessionId}` as before; no `{vaaSessionId}` anywhere in the docs.
- Parameters stay in the URL; a forwarded link carries the trackingId.
- Variants: deep partial, lists replace whole, cannot name `testConditions`; bad variant dropped alone, bad name or non-map drops all; a variant setting `survey` must include `linkTemplate`; the merged layer is re-validated when applied; variants reach page settings only. The loads that keep the base settings are named precisely: election/constituency selection (`selectionData.ts`) and the all-nominations route's `entities.showAllNominations` check (`(voters)/nominations/+layout.ts`).
- A variant can set `analytics.trackEvents: false` (silences its group) or `access.underMaintenance: true` (the maintenance check reads the merged settings in the root layout, so it does close the app for that group).
- Conditions apply in every app of the tab (the app context is shared); a project closed for voters gives anonymous visitors no conditions (`get_public_app_settings`).
- Publishers' example: `B` enables `questions.resultsPreview`, `C` sets `results.sections: ["candidate"]`; link form `https://vaa.example.org/?testCondition=B&trackingId=<respondent id>`.

## Verification

- `generate:component-docs` then `generate:docs` (the latter moves the pages into the site and formats, as in 226-06/227-09): only the `ResultsPreview` page changed; the index did not need to change. A second `generate:docs` run changed nothing further.
- Docs Prettier (`cd apps/docs && yarn prettier --check <pages>`): clean on all five pages.
- `eventCatalogue.test.ts` 12 pass; docs `test:unit` 48 pass; `grep -r vaaSessionId apps/docs/src`: nothing.

## E2E

No E2E run, delta 0 (no product code).

## Deviations from Plan

1. **Heading form.** The plan's verify greps `### testConditions`; the page writes every section heading with backticks, so the new one is ``### `testConditions` `` for consistency. The literal grep therefore misses it; `grep -F '### \`testConditions\`'` finds it. Anchors `#testconditions` resolve through rehype-slug.
2. **Nominations gate wording.** The research and plan call it "the nominations gate"; in the code it is the all-nominations route's `entities.showAllNominations` check, and all three pages say that rather than an election-level nominations check.
3. **Generator command.** `generate:component-docs` alone writes only to `apps/docs/scripts/.temp`; `generate:docs` was run to copy into the site (as 227-09 did).
4. **Research-study note** went into `what-data-should-be-collected` (the page describing usage data), which also amends its "nothing is stored on the voter's device for analytics except their consent choice" sentence. `what-other-information-is-collected` (about candidates' and parties' data) is untouched.

## Notes for later plans

- Plan 11 (quality pass): the docs now state everything the `anl-*` lens checks; the privacy-mechanism and checklist wording is the place to look for any lens finding about the trackingId exception.
- Plan 13 (phase close): ANLT-01 / ROADMAP criterion 1 and ANLT-03 / criterion 3 wording still need the D-02 and D-09 edits (not done here by rule).

## Self-Check: PASSED
