---
phase: 224-content-pages
plan: 06
subsystem: frontend
tags: [voter-app, intro, results, hero, video, markdown]
requires: [224-02, 224-03, 224-04]
provides:
  - intro page on PageHero, loadPageHeroVideo and Markdown, IntroSteps gated by intro.showSteps
  - results hero (video retained within the results routes) and Markdown ingress
  - markdownLink
affects: [224-09, 224-10]
tech-stack:
  added: []
  patterns: [video hero loaded once from the persistent results layout with retainWithin]
key-files:
  created:
    - apps/frontend/src/routes/(voters)/intro/page.svelte.test.ts
    - apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/layout.svelte.test.ts
  modified:
    - apps/frontend/src/routes/(voters)/intro/+page.svelte
    - apps/frontend/src/routes/(voters)/(located)/results/[[electionTab]]/+layout.svelte
    - apps/frontend/src/lib/utils/markdown.ts
    - apps/frontend/src/lib/utils/markdown.test.ts
key-decisions:
  - "RESULTS_ROUTE_SCOPE ('/(voters)/(located)/results') is a named constant with TSDoc in the results layout, the layout that loads the video"
  - "markdownLink escapes \\, [ and ] in the text and percent-encodes space, ( ) < > in the href through a fixed table"
  - "The results error branch (no nominations) keeps its own HeroEmoji; only the results branch takes the project hero"
metrics:
  duration: 30 min
  completed: 2026-12-19
---

# Phase 224 Plan 06: Intro and results on the content model Summary

The intro page shows the project's hero, and a video hero plays in the layout player. Its ingress renders as Markdown, and its steps list shows unless `intro.showSteps` is false, video or not. The results page shows the project's hero, including a video that the layout player keeps across in-results navigation. Its ingress renders as Markdown, and the questions link is built by `markdownLink`. No `(located)` load changed.

## What was built

- **Intro** (`intro/+page.svelte`):
  - `PageHero` (`voter-intro-hero`) and `loadPageHeroVideo` read `voterCtx.appCustomization.current.pages?.intro?.hero`.
  - `<Markdown text={t('dynamic.intro.ingress')} class="text-center" />` renders the ingress.
  - `{#if voterCtx.appSettings.intro.showSteps}<IntroSteps …/>{/if}` gates the steps.
  - The docstring lists `intro.showSteps`, `frontPage.skipIntro` and the hero.
- **`markdownLink(text, href)`** (`markdown.ts`): returns `[text](href)`, with the text's `\`, `[` and `]` escaped and the href's space, `(`, `)`, `<` and `>` percent-encoded.
- **Results** (`results/[[electionTab]]/+layout.svelte`):
  - `PageHero` (`voter-results-hero`) is passed to `MainContent` only when `pageHeroInFigure`.
  - `loadPageHeroVideo(…, { retainWithin: RESULTS_ROUTE_SCOPE })`, where `RESULTS_ROUTE_SCOPE` is `'/(voters)/(located)/results'`.
  - The results and browse ingress render through `Markdown`. The browse ingress passes `questionsLink: markdownLink(<link text>, getRoute.current('Questions'))`.
  - `sanitizeHtml` is no longer imported. The docblock gains a "Content concerns" list.
- **Invariant:** no `+layout.ts` or `+page.ts` under `(located)` changed. `git diff --name-only e4aa036ff..HEAD -- "apps/frontend/src/routes/(voters)/(located)" | grep -E "\+(layout|page)\.ts$"` prints nothing (exit 1). `layout.tracking.test.ts` is green. The layout reads no URL in a load.

## Deviations from Plan

1. **[Rule 2] New results layout mount test.** No results-layout mount test existed, so `layout.svelte.test.ts` was written against a fake voter context, with `$app/state` and `$app/navigation` mocked and the children as a raw snippet. Its browse case checks that a link text containing `[5]` stays one link to `/questions` with `rel="noopener noreferrer"`.
2. **[Verdict] Video hero on results:** as amended by plan 01. A `video` or `none` hero passes no hero snippet.

## TDD Gate Compliance

Task 1: red 7d92fa707, then green f8e98dddf. Task 2: red 87dcf91de, then green cd605eca0.

## Verification

- `vitest run "src/routes/(voters)/intro"`: 7 tests green. `vitest run src/lib/utils/markdown.test.ts "src/routes/(voters)/(located)"`: 58 tests green, `layout.tracking.test.ts` included.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. ESLint and Prettier are clean on the touched files.
- Lint chain green: turbo lint, eslint tests, typecheck:tests, turbo typecheck, supabase typecheck and every `assert:*`. `yarn test:unit` green: 27 of 27 tasks.
- Served change on `/intro` and the results page. With the defaults it is visually equal: the emoji heroes and the steps are shown. No E2E run, delta 0. Plan 10 runs `voter-journey` and `voter-results-redraw`.

## Flags for Kalle's localized-images branch

None of these changed: storedImage, storedCustomization or staticSettings schemas, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, the provider's customization resolution, account mail settings.

## Self-Check: PASSED

The two new test files exist. Commits 7d92fa707, f8e98dddf, 87dcf91de and cd605eca0 are in `git log`.
