# Phase 223: Front Pages and Sharing - Context

**Gathered:** 2026-12-18
**Status:** Ready for planning
**Source:** discussion with Kalle in the project thread (2026-12-18); questions prepared from the code at 24e19a83a

<domain>
## Phase Boundary

The Voter, Contestant and Admin Apps open on front and login pages built from the project's branding (FRONT-01..04), and a voter can share the app from the top bar with links that preview as the project (BAR-05). Out of scope: the content model for About/Info/Privacy and the intro video (Phase 224), hiding nav items and front-page links (BAR-03/BAR-04, deferred), an Admin App editor for dynamic settings, an editor preview of voter pages.

</domain>

<decisions>
## Implementation Decisions

### Already locked by earlier phases (do not reopen)
- Branding lives in `app_settings.customization`, validated by the strict `StoredCustomizationSchema` on write and dropped member by member on read (219). New members are top-level, strict at every level, each with a rejection test.
- A poster is a light image plus an optional dark one, chosen by `<picture media="(prefers-color-scheme: dark)">` (`PosterImage.svelte`); alt text is per locale (220 D-12).
- The header carries no image; the share action goes in the voter top-bar actions snippet (218).
- Saving branding is live with no draft; only `project.edit_app_settings` holders save (220).
- Every image upload uses the shared `Input type="image"`, every per-locale text `Input type="text-multilingual"` (operator review preference).

### D-01 Front-page and share texts (FRONT-01)
Keep the existing translation keys (`dynamic.appName`, `dynamic.frontPage.ingress`, `dynamic.frontPage.startButton`), overridable per project and locale through `customization.translationOverrides`. Add share title/description as translation keys in the same way. No new text store (Phase 224 owns the content model). The front-page `data-testid` contract (`voter-home`, `voter-home-start`, `voter-home-info-link`, `voter-home-about-link`) still holds.

### D-02 Front-page steps list (FRONT-02, L10)
The same steps `/intro` computes today (from `electionsSelectable`, `constituenciesSelectable`, `usesSingleConstituencyGroup`), extracted into one shared component used by both `/intro` and the front page, shown on the front page when a setting is on. Wording via translation overrides. It renders only once election data has loaded, as on `/intro`.

### D-03 Skipping `/intro` (FRONT-02, L10)
Two independent booleans in `app_settings.settings` (names at the planner's discretion, e.g. `frontPage.showSteps`, `intro.skip`), both default off. With skip on, Start goes where Intro's Continue would (Constituencies or Elections). `/intro` stays reachable by URL.

### D-04 Partner logo strip (FRONT-03, F9)
An ordered `partnerLogos` array in the customization. Each entry: an image (light, optional dark), an optional replacement image per locale (e.g. the EU co-funding mark differs by language), a per-locale alt, and an optional link. Rendered on the Voter App front page.

### D-05 Link preview image and Open Graph (BAR-05)
A new `shareImage` image slot. **Kalle: recommend 1200x630 but do not enforce the size**; the editor states the recommendation. PNG or JPEG only (crawlers ignore WebP and SVG). Fallback order: `shareImage`, then the voter `poster`, then a shipped static image. Open Graph (and Twitter card) tags are server-rendered on every Voter App page, with absolute URLs from `ORIGIN`; title and description from D-01's keys.

### D-06 Share action (BAR-05)
A top-bar icon on every voter page, behind a global `header.showShare` setting (default on), like `header.showHelp`. It calls `navigator.share` where available; otherwise it copies the link and announces "Link copied" in a live region. The shared URL is always the front page in the current locale (no voter state in the link). No third-party share endpoints.

### D-07 Posters before launch (FRONT-04)
Add an `adminPoster` member (falls back to `/images/hero-admin.png`) shown on the Admin App login page; the Contestant App login keeps `contestantPoster`; both login pages also show the project's logo. **Kalle: make the voter `poster` public before launch as well**, because a customisable "not open yet" screen is likely to follow. So a new migration extends `get_public_app_settings` with `poster`, `contestantPoster` and `adminPoster` (plus pgTAP), reversing 00033's exclusion of posters; update that function's comment accordingly. The closed-project screen may then show the voter poster; building a customisable closed screen itself is not in this phase.

### D-08 Branding editor scope
The editor gains image slots for `adminPoster` and `shareImage` and a partner-logo list editor (shared image `Input` and `text-multilingual` alt, add/remove/reorder). Settings (steps, skip, share toggle) and texts are set by import, dev-seed or translation overrides in this phase.

### Decisions after research (assumptions made at planning, 2026-12-18; operator to confirm or overrule)
Planning ran without the operator. Each item below is the planner's recommendation, built into the plans; overruling one changes only the plan named.

- **A1 Logo on the login pages (D-07, plan 07):** the header `AppLogo` already shows the project's logo on every page of all three apps, both login pages included, and `perm-closed-project` asserts it. No second logo is added to the page body. Recommendation: keep one logo; add a body logo only if Kalle wants it.
- **A2 `shareImage` public too (D-05/D-07, plan 02):** `get_public_app_settings` answers `shareImage` beside the three posters, so a link to a project still closed for voters previews with its share image (the OG tags render on the closed screen too). It is promotional by nature. Translation overrides stay private, so a closed project previews with the compiled share texts.
- **A3 Poster shape for `adminPoster` and `shareImage` (plan 01):** both use `StoredPosterSchema` (light, optional dark, alt per locale); the share image's alt becomes `og:image:alt`.
- **A4 `og:url` (plan 09):** the front page in the current locale, the same URL the share action shares.
- **A5 Setting names (D-03/D-06, plan 01):** `header.showShare` (default true), `frontPage.showSteps` and `frontPage.skipIntro` (default false), the two front-page booleans under one new top-level `frontPage` member.
- **A6 Partner logo shape and limits (D-04, plans 01/08/11):** at most 12 entries; each has an `id` (UUID, for stable editing), light `path`, optional `pathDark`, optional `byLocale` replacements (light and optional dark per locale), alt per locale and one optional `http(s)` link opened in a new tab with `rel="noopener noreferrer"`. Raster files up to 512 KiB, SVG up to 128 KiB (sanitised), so one entry's form (16 files) stays under the existing 11 MB body limit. Reordering is by Move up / Move down buttons (keyboard and screen-reader operable), not drag.
- **A7 Share image files (D-05, plan 08):** PNG or JPEG up to 2 MiB; in the OG fallback a WebP voter poster is skipped in favour of the static image, because crawlers ignore WebP.
- **A8 No analytics event for sharing (plan 10):** a share event would need the event schema's privacy review (Phase 228).
- **A9 Closed screen unchanged (D-07):** the maintenance screen of a closed project keeps its emoji hero; showing the voter poster there waits for the customisable closed screen.
- **A10 Visual baselines (plan 15):** the share icon changes the header in the voter-results screenshots, so those two CI baselines are re-captured from CI's Linux actuals (as in 222-16).
- **A11 Steps wording (D-02, plan 05):** the front-page steps reuse the `dynamic.intro.list.*` keys, so one override changes both pages.
- **A12 Static share image (D-05, plan 09):** `apps/frontend/static/images/share-default.png`, 1200x630, under 300 KB, generated once with ImageMagick from the shipped hero art (a tool on the box, not a dependency).

### Claude's Discretion
Setting names, component boundaries, the static fallback share image, how the logo strip lays out responsively, and test-fixture shape, within the repo's conventions.

</decisions>

<canonical_refs>
## Canonical References
- `apps/frontend/src/routes/(voters)/+page.svelte`, `(voters)/intro/+page.svelte`
- `apps/frontend/src/routes/contestant/login/+page.svelte`, `routes/admin/login/+page.svelte`
- `apps/frontend/src/lib/dynamic-components/topBarActions/VoterTopBarActions.svelte`, `lib/contexts/layout/layoutContext.type.ts`
- `apps/frontend/src/routes/+layout.svelte` (root head), `routes/+layout.ts` (customization awaited)
- `packages/app-shared/src/data/schemas/storedCustomization.schema.ts`, `packages/app-shared/src/settings/dynamicSettings.type.ts`
- `apps/frontend/src/lib/admin/branding/brandingGroups.ts`, `lib/admin/branding/components/ImageSlot.svelte`, `routes/admin/(protected)/branding/+page.svelte`
- `apps/supabase/supabase/schema/106-app-settings.sql` (`get_public_app_settings`), migration 00033
- `tests/tests/utils/testIds.ts`, `tests/tests/fixtures/voter/voterHomePage.fixture.ts`
- Prior art: `deploy-kisam-vaa-2026` commits 94f52af5b (share) and 5223cbc8b (OG tags), cited in `.planning/workstreams/voter-production/research/FEATURES.md`
</canonical_refs>
