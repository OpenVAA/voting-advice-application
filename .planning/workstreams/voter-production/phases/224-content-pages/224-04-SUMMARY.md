---
phase: 224-content-pages
plan: 04
subsystem: frontend
tags: [customization, provider, hero, video, navigation]
requires: [224-02]
provides:
  - AppCustomization.pages and ResolvedPageHero
  - parseStoredContentPages
  - parseStoredPartnerLogos on pickLocaleImage
  - PageHero, pageHeroInFigure, pageHeroVideo, loadPageHeroVideo (with retainWithin)
  - videoNavigationAction and video.load(content, { retainWithin })
  - Video endTrackingOnNavigate prop
affects: [224-05, 224-06, 224-09, 224-10, feat/localized-branding-images]
tech-stack:
  added: []
  patterns: [scoped video retention decided in client navigation hooks]
key-files:
  created:
    - apps/frontend/src/lib/api/adapters/supabase/utils/parseContentPages.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/parseContentPages.test.ts
    - apps/frontend/src/lib/dynamic-components/pageHero/PageHero.svelte
    - apps/frontend/src/lib/dynamic-components/pageHero/PageHero.type.ts
    - apps/frontend/src/lib/dynamic-components/pageHero/pageHero.ts
    - apps/frontend/src/lib/dynamic-components/pageHero/pageHeroVideo.svelte.ts
    - apps/frontend/src/lib/dynamic-components/pageHero/index.ts
    - apps/frontend/src/lib/dynamic-components/pageHero/PageHero.svelte.test.ts
    - apps/frontend/src/lib/dynamic-components/pageHero/pageHero.test.ts
    - apps/frontend/src/lib/dynamic-components/pageHero/pageHeroVideo.svelte.test.ts
    - apps/frontend/src/lib/dynamic-components/pageHero/__tests__/PageHeroVideoHarness.svelte
    - apps/frontend/src/lib/contexts/layout/videoNavigation.ts
    - apps/frontend/src/lib/contexts/layout/videoNavigation.test.ts
  modified:
    - apps/frontend/src/lib/contexts/app/appCustomization.type.ts
    - apps/frontend/src/lib/api/adapters/supabase/utils/parsePartnerLogos.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts
    - apps/frontend/src/lib/contexts/layout/VideoController.svelte.ts
    - apps/frontend/src/lib/contexts/layout/VideoController.svelte.test.ts
    - apps/frontend/src/lib/contexts/layout/layoutContext.svelte.ts
    - apps/frontend/src/lib/contexts/layout/layoutContext.type.ts
    - apps/frontend/src/lib/contexts/layout/index.ts
    - apps/frontend/src/lib/components/video/Video.svelte
    - apps/frontend/src/lib/components/video/Video.type.ts
    - apps/frontend/src/lib/layouts/main/Layout.svelte
    - apps/frontend/src/lib/components/markdown/Markdown.svelte
key-decisions:
  - "One ResolvedPageHero type for all five pages (results takes the video hero), AppCustomization.pages is Partial<Record<ContentPage, { hero? }>>"
  - "An image hero resolves through pickLocaleImage then parseStoredPoster, so it is a full Image (thumbnail formats included); an unresolvable image falls back to the emoji"
  - "retainWithin is a readonly member of the public VideoController interface, because Layout.svelte reads it for the tracking decision"
  - "A drawer-opening navigation pauses but keeps the tracking event open; only a 'clear' navigation ends it"
metrics:
  duration: 60 min
  completed: 2026-12-19
---

# Phase 224 Plan 04: Provider resolution, PageHero and the scoped video retention Summary

The provider now resolves `customization.pages` for each request's locale through `pickLocaleImage`, and the partner logos use the same resolver. A single `PageHero` renders the emoji or image hero. The layout's video player can now keep a page's video playing through navigations inside a route-id scope; the results page will use this for its video hero.

## What was built

- **Types and provider:**
  - `AppCustomization.pages?: Partial<Record<ContentPage, { hero?: ResolvedPageHero }>>`, where `ResolvedPageHero` is `emoji | image (Image) | video (StoredVideoField) | none`.
  - `parseStoredContentPages` resolves image heroes to the locale's files, with alt fallback to the default locale. It copies `emoji` and `none`, keeps a video in its stored form, and leaves out pages without a hero.
  - `resolveCustomization` sets `result.pages`. A malformed `pages` member is dropped alone, with one parse-failure record.
- **Partner logos:** `parseStoredPartnerLogos` calls `pickLocaleImage(entry, locale)`. Every existing test passes unchanged.
- **`PageHero`:** a `<figure data-hero-type>` holding a `HeroEmoji`, or a `PosterImage` with light and dark sources and the alt. The figure is `role="presentation"` for the emoji and for an image without alt. It renders nothing for `video` or `none`. Helpers: `pageHeroInFigure` and `pageHeroVideo`.
- **`loadPageHeroVideo(getHero, { retainWithin })`:** one effect that loads a video hero into the layout player. It does not reload a structurally equal video while the player still holds content.
- **Scoped retention** (Kalle's verdict on A4):
  - `videoNavigationAction(retainWithin, from, to)` returns `'clear'` when the target is outside the prefix or missing, `'pause'` when the entity drawer opens, and `'keep'` otherwise.
  - `VideoController.load` takes `retainWithin` and records it on success (a later load without it clears it). It is not passed on to the player.
  - The layout's `beforeNavigate` follows the action, and `afterNavigate` is unchanged. Without `retainWithin` every navigation behaves exactly as before.
- **Tracking:** `Video.svelte` would otherwise end its tracking event on every navigation, and a new event starts only on mount or load, so after a kept navigation the rest of the viewing would go untracked. Video now has `endTrackingOnNavigate`. `Layout.svelte` passes `videoNavigationAction(...) === 'clear'`, so one viewing stays one event through tab switches and a drawer.
- **Invariants:** no `+layout.ts` or `+page.ts` is in this plan's diff, and `layout.tracking.test.ts` is green. The video container carries no `view-transition-name`.

## Deviations from Plan

1. **[Verdict] One hero type.** There is no `ResolvedResultsHero`.
2. **[Rule 3] Test fixtures.** `StoredVideoField` requires `poster`, so the red-commit fixtures were completed in the feat commit. The `PageHero` mount test mocks the layout context, because the barrel pulls in `pageHeroVideo`, which reads it.
3. **[Rule 2] Tracking finding applied.** As Task 3's read_first asked, `Video.svelte`, `Video.type.ts` and `Layout.svelte` were added to this task's files for `endTrackingOnNavigate`.
4. **[Rule 3] `retainWithin` on the public interface.** `Layout.svelte` reads it, so it is a readonly member of `VideoController` rather than an off-interface field.
5. **[Rule 1] Comment hygiene.** `assert:comment-hygiene` refused the bare `@component` line in `Markdown.svelte` (plan 03) and `PageHero.svelte`. Both were joined in 910e1f744.
6. **File name.** The helper's host test is `pageHeroVideo.svelte.test.ts` (it needs runes for its `$state` props) with the harness in `__tests__/PageHeroVideoHarness.svelte`; the plan's `pageHero.test.ts` holds the pure helpers.

## TDD Gate Compliance

Each task has its red commit before its green one: Task 1 0b6089b08 then 36c5de5c3; Task 2 d3ba1e987 then 31a8e2ed8; Task 3 aa35b6892 then 5030c432f. 910e1f744 is a style fix.

## Verification

- Scoped vitest is green:
  - adapters: 909 passed;
  - pageHero and layout: 41 passed;
  - video, layout, pageHero and `layout.tracking.test.ts`: 609 passed;
  - contexts, video, layouts, dynamic-components and `(voters)`: 1835 passed.
- Full frontend vitest after the last code commit: 521 files, 13899 passed, 33 skipped.
- `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings.
- `assert:unit-coverage`, `assert:comment-hygiene`, `assert:declared-imports`, `assert:video-webkit-wiring`, `assert:no-session-in-loads` and `assert:adapter-casts` pass.
- No page uses these pieces yet. Nothing served changes, apart from the video tracking decision, which is identical without `retainWithin`. No E2E run, delta 0.

## Flags for Kalle's localized-images branch

- **supabaseDataProvider.ts customization resolution changed:** the `result.pages = parseStoredContentPages(...)` line and its docblock (36c5de5c3).
- **parsePartnerLogos.ts now uses `pickLocaleImage`** (36c5de5c3).
- Unchanged: storedImage, storedCustomization and staticSettings schemas, ImageSlot.svelte, brandingActions.ts, brandingUpload.ts, account mail settings.

## Self-Check: PASSED

All created files exist; commits 0b6089b08, 36c5de5c3, d3ba1e987, 31a8e2ed8, aa35b6892, 910e1f744 and 5030c432f are in `git log`.
