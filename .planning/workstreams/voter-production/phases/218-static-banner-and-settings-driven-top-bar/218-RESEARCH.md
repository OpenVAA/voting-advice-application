# Phase 218: Static Banner and Settings-Driven Top Bar - Research

**Researched:** 2026-12-12 (inline, codebase only; no external libraries involved)
**Confidence:** HIGH (every claim below is a grep or a file read at `b2dbd66c7`)

## Findings

1. **Header-image users are three, not two.** CONTEXT D-06 names the voter front page and the Admin App login. `routes/contestant/login/+page.svelte:134` also sets `topBarSettings.use({ imageSrc: ... contestantPoster ... })`, and `routes/contestant/login/page.svelte.test.ts:240` asserts it (`'shows the contestant poster in the top bar'`). D-06's rule (move the image into the page) applies to it as well.
2. **Dark mode is the OS preference only.** `app.css:85` applies the dark palette under `prefers-color-scheme: dark` when no `data-theme` is set, and nothing in `src` sets `data-theme`; `darkMode` in the component context is the same media query read in JS (SSR default `false`). So `<picture><source media="(prefers-color-scheme: dark)" srcset=…><img …></picture>` chooses the poster with no JS read and no SSR mismatch (D-06's "where cheap").
3. **`MainContent` already has a `hero` snippet** (`MainContent.svelte:78`), rendered above the title and hidden while a video plays. The moved image goes there; no new layout slot is needed.
4. **Stored settings are a strict schema with partial preserve.** `StoredSettingsSchema` (`packages/app-shared/src/data/schemas/storedSettings.schema.ts`) is a `z.strictObject`; `parseWithPartialPreserve` drops a refused top-level member and reports it at `error`. Removing `headerStyle` from the schema outright would make every older row that stores it log an error on each read. D-05 ("ignored on read, not rejected") is met by keeping `headerStyle` as an accepted, discarded member (`z.unknown().optional().transform(() => undefined)`), and the new member's enum is guarded with `.catch(undefined)` as `contestantApp.questions` is, so an unknown shade falls back to the default instead of dropping the whole `header` root.
5. **No SQL touches `headerStyle`.** grep over `apps/supabase` finds no seed or migration that writes it; only `dev-seed/src/templates/e2e/base.ts` seeds it (CONTEXT's mention of `templates/default.ts` is stale: it has none). `dev-seed/tests/templates/base-app-settings.test.ts:72` lists `headerStyle` among the top-level keys.
6. **Setting placement.** The existing `header` root (`showFeedback`, `showHelp`) is the natural home: `header.background: 'base-100' | 'base-200' | 'base-300'`, default `'base-300'`. Tailwind needs literal class names, so `Header.svelte` maps the value through a constant record to `bg-base-100|200|300` (each `var(--color-base-N)`).
7. **Banner action usage per app** (grep of `topBarSettings.use` / `useTopBar`): voter pages use feedback, help, results, return (info/about/privacy), and the questions layout sets its own actions; the Contestant App uses logout (layout) and return (preview); the Admin App uses logout. Video is loaded only by voter and contestant question pages. `results` is only meaningful with a voter context (today it renders disabled elsewhere).
8. **Generated component docs.** `apps/docs/.../frontend/components/generated/` is produced by `yarn docs:components` from `components/`, `contestant/` and `dynamic-components/`; new components there need it re-run.
9. **E2E contract.** testids used by specs: `header-feedback`, `header-help` (perm-show-feedback-survey, perm-header-show-help), `voter-banner-results` (voter-journey), `nav-menu-toggle` (navMenu fixture, adminLoginPage fixture `toggle.closest('header')`). The visual baselines cover contestant-preview and voter-results only; the header there is base-300 before and after, so no pixel change is expected from this phase.
10. **Last full run:** `tests/e2e-runs/217-full`, 1027 passed of 1027, 138 projects (217-06-SUMMARY).

## Base tip at phase start
`ship/preference-order-8-planning` = `46183e4b2` (unchanged since the branch cut; contained in HEAD).
