---
phase: 224-content-pages
plan: 01
subsystem: planning
tags: [spike, markdown, sanitisation, content-pages, checkpoint]
requires: []
provides:
  - 224-SPIKE.md (measurements, comparison, prototype, library table, operator verdict)
  - verdict marks on A1-A4 and A7 in 224-CONTEXT.md
  - plans 02-06, 09, 10 amended to the verdict
affects: [224-02, 224-03, 224-04, 224-05, 224-06, 224-09, 224-10]
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/voter-production/phases/224-content-pages/224-SPIKE.md
  modified:
    - .planning/workstreams/voter-production/phases/224-content-pages/224-CONTEXT.md
    - .planning/workstreams/voter-production/phases/224-content-pages/224-0{2,3,4,5,6,9}-PLAN.md, 224-10-PLAN.md, 224-UI-SPEC.md, 224-VALIDATION.md
key-decisions:
  - "Model (a), translation overrides plus typed slots (Kalle 2026-12-19, confirmed)"
  - "marked@18.4.1, exact pin in apps/frontend (Kalle 2026-12-19, confirmed on a separate card)"
  - "Raw HTML in a content text is passed to the tight sanitiser, not escaped (Kalle overruled A3)"
  - "All five pages, results included, take the video hero; the results video is kept across in-results navigation by a scoped retention in the layout player (Kalle overruled A4's results exclusion)"
  - "New setting intro.showSteps (default true) hides the intro page's own steps (Kalle overruled A7)"
metrics:
  duration: 95 min (Task 1 and verdict application; checkpoint wait excluded)
  completed: 2026-12-19
---

# Phase 224 Plan 01: Content-Model Spike Summary

The spike measured the five pages and their catalogue texts, compared the two content models, and proved the Markdown render path in a scratchpad prototype. Kalle then decided: model (a) with `marked@18.4.1`, raw HTML sanitised rather than escaped, a video hero on the results page too, and a new `intro.showSteps` setting.

## What was measured

- **Keys:** the project-content keys each of the five pages renders (224-SPIKE.md M1). Privacy also has `dynamic.privacy.heroEmoji`.
- **Catalogue HTML:** 126 values sit under the rendered keys across the 7 locales. 28 of them hold HTML: `about.content` and the three `about.organizationMatching.content` variants, in each of the 7 locales. The 42 plain body values render as Markdown with unchanged visible text.
- **Overrides:** no dev-seed template or E2E fixture overrides any content key. Only `aboutPage.fixture.ts` reads one of them, from the catalogue, and strips its tags before comparing.
- **Libraries against the 7-day age gate (2026-12-19):**
  - `marked@18.4.1`: 11 days old, 0 dependencies, ESM. Passes.
  - `marked@18.4.2`: passes on 2026-12-22.
  - `markdown-it@15.1.1`: published today, so it passes only on 2026-12-26; it has 6 dependencies.
  - `micromark@4.0.3`: has 18 direct dependencies.
- **Prototype:** 23 payloads went through the render path with escaping, and again with raw HTML sanitised. Both runs came out structurally clean, with `rel="noopener noreferrer"` forced on every link. In sanitise mode, the 28 shipped HTML values render with identical text and tags.

## Verdict (Kalle, 2026-12-19 19:59 Helsinki)

"1a 3 sanitize 4 enable for results as well 5 add setting", and for question 2 "Yes, marked@18.4.1". 224-SPIKE.md § Verdict records each answer and its design. 224-CONTEXT.md marks A1 and A2 confirmed, A3 overruled, A4 partly overruled and A7 overruled.

## Deviations from Plan

1. **[Rule 3 - Blocking] Prototype without `npm install`.** The plan asked for `npm install` in the scratchpad, but the coordinator's brief forbade installing any package. So the `marked@18.4.1` tarball was fetched with `npm pack`, its integrity was checked against the registry, and it was imported by file path. DOMPurify 3.5.1 and jsdom were the copies already in the repository's `node_modules`, used read-only.
2. **Literal acceptance line on the payload outputs.** "No output contains `onerror`, `onclick`, `style=`, `javascript:` …" could not hold together with the escaping design: escaped tags keep those words as visible text. The SPIKE therefore records a structural check (elements, attributes and hrefs) beside the literal one. Under the verdict (sanitise mode) the literal line holds for every row except 18, where `javascript:` is only the visible text of a link with no `href`.
3. **Plans amended in a single pass.** The plan asked for one `docs(224-01): apply the spike verdict to plans NN` commit. That commit (26aa5a184) also adds a third task to plan 04: the scoped video retention the results video needs (`videoNavigationAction`, `retainWithin`, an equal-value guard in `loadPageHeroVideo`). Plan 06 now uses it for results and gates `IntroSteps` on `intro.showSteps`.

## Commits

- 6b0fa759f docs(224-01): content-model spike, measurements and render-path prototype
- de573028d docs(224-01): state at the content-model checkpoint
- 26aa5a184 docs(224-01): apply the spike verdict to plans 02-06, 09 and 10
- bb198583f docs(224-01): content-model spike and verdict

## Flags for Kalle's localized-images branch

None of these changed: storedImage, storedCustomization or staticSettings schemas, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, the provider's customization resolution, the account mail settings function.

## Verification

- No file under apps/, packages/, tests/ or yarn.lock changed (`git status --short apps packages tests yarn.lock` empty). No E2E run, delta 0.
- PAGES-01 is not marked complete: plan 224-10 still carries it.

## Self-Check: PASSED

224-SPIKE.md and this SUMMARY exist; commits 6b0fa759f, de573028d, 26aa5a184 and bb198583f are in `git log`; `grep "confirmed by Kalle\|overruled by Kalle" 224-CONTEXT.md` matches 5 lines; 224-SPIKE.md no longer says "pending Kalle".
