# Phase 218: Static Banner and Settings-Driven Top Bar - Context

**Gathered:** 2026-12-12
**Status:** Ready for planning

<domain>
## Phase Boundary

`Banner` becomes a static component that renders the actions each app's layout supplies. The header becomes static: one named base colour of the theme as its background, no image, no `darkMode` branch, correct on the first SSR paint. BAR-01 and BAR-02.

**Descoped at discuss:** BAR-03 (L8, hiding nav items and front-page links) and BAR-04 (L9, hiding the results search) are not implemented in this phase. They were moved to Future Requirements in REQUIREMENTS.md, and ROADMAP.md was rewritten to match.

</domain>

<decisions>
## Implementation Decisions

### Banner actions (BAR-01)
- **D-01:** Each app's root layout (voter, contestant, admin) supplies an `actions` snippet. `Banner` renders it and imports no app context: no `getVoterContext`, `getContestantContext` or `getAdminContext`, and no `appType` branching.
- **D-02:** The per-page toggles (`topBarSettings.actions`: return, cancel, results, help, feedback, logout, and the return and cancel labels and callbacks) stay in the layout context. Each app's own actions component reads them. The shared buttons (help, feedback, video transcript toggle) are reused through small static components, not duplicated per app (Claude's discretion on the split).
- **D-03:** The existing header `data-testid`s (`header-logout`, `header-feedback`, `header-help`, `voter-banner-results`, …) are kept, so the E2E contract holds unchanged.

### Header colour (BAR-02)
- **D-04:** The over-image colour variant is removed. The header background is one setting naming a base shade, `base-100 | base-200 | base-300`, with default `base-300` (today's look). It is applied as `var(--color-<name>)`, so it follows the light and dark palette in CSS with no `darkMode.current` read and no flash. Only base shades are allowed because 217's pair table already guarantees the header's text and icons against them.
- **D-05:** `settings.headerStyle` (`dark`/`light` `bgColor`/`overImgBgColor`, `imgSize`, `imgPosition`) is replaced by this single setting (name and placement are Claude's discretion, e.g. `header.background`). The stored-settings schema, the defaults, dev-seed templates (`templates/default.ts`, `e2e/base.ts` seed `headerStyle`) and the docs follow. Old stored `headerStyle` values are ignored on read, not rejected (stored settings are validated; keep loads of older rows working).

### Header image removed
- **D-06:** The header never carries an image. All header-image logic is removed: `topBarSettings.imageSrc`, the `--background-size`/`--background-position` styling and `imgSize`/`imgPosition`. The pages that set a header image today, the voter front page `(voters)/+page.svelte` and `admin/login/+page.svelte`, render their image inside their own page content instead. This is a minimal move that keeps the pages complete; Phase 223 rebuilds the front pages properly. The light/dark poster choice should be made in CSS or `<picture>`, not from `darkMode.current`, where that is cheap to do in the move.
- **D-07:** Since the header over an image is gone, "transparent over image" is moot: the header is always its named colour.
- **D-08:** The visible changes, on the front page and the admin login (the image moves out of the header), are expected. Screenshot baselines are regenerated in the visual container within this phase, and the before/after is recorded.

### Claude's Discretion
- The component split for the actions, the setting's name and placement, and how the image is laid out in the pages in the interim (223 restyles them).

### Folded Todos
- `.planning/todos/pending/2026-08-28-banner-static-component-arbitrary-header-content.md` (#765): resolved by D-01..D-03.
- `.planning/todos/pending/2026-08-28-header-style-settings-refactor.md`: resolved by D-04..D-07 (the derivation collapses to one named colour).

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `.planning/workstreams/voter-production/ROADMAP.md` § Phase 218 (rewritten at discuss)
- `.planning/workstreams/voter-production/REQUIREMENTS.md`: BAR-01 and BAR-02; BAR-03 and BAR-04 under Future Requirements
- `.planning/workstreams/voter-production/phases/217-theme-derivation-foundation/217-CONTEXT.md`: the pair table (D-06) the base-shade header relies on
- `.planning/workstreams/voter-production/research/ARCHITECTURE.md`: the Header and Banner rows and the "theme decisions in CSS" pattern. Its `customization.theme.header` per-scheme colours proposal is **superseded** by D-04 here.
- `apps/frontend/src/lib/layouts/main/Banner.svelte`, `Header.svelte`, `apps/frontend/src/lib/contexts/layout/layoutContext.type.ts`
- `packages/app-shared/src/settings/dynamicSettings.type.ts` (`headerStyle`), `dynamicSettings.ts`, `storedSettings.schema.ts`
- `apps/frontend/src/routes/(voters)/+page.svelte`, `apps/frontend/src/routes/admin/login/+page.svelte`: the current header-image users
- The two folded todos above

</canonical_refs>

<code_context>
## Existing Code Insights

- `Banner.svelte` imports all three app contexts and branches on `appType`; `LogoutButton` is already shared, with the app's own logout passed in.
- `Header.svelte:45-48` is the `darkMode.current` derivation that causes the SSR mismatch.
- `Banner.svelte.test.ts`, `Layout.svelte.test.ts` and `admin/layout.svelte.test.ts` cover the current shape and will need updating.
- The root layouts per app are `routes/(voters)/+layout.svelte`, `routes/contestant/+layout.svelte` and `routes/admin/+layout.svelte`.

</code_context>

<specifics>
## Specific Ideas

- The user wants the header simple and static: one colour, no image. Images belong on the front page.

</specifics>

<deferred>
## Deferred Ideas

- BAR-03 / L8: hide nav items and front-page links by setting.
- BAR-04 / L9: hide the results text search by setting.
- Phase 219 note: there is no per-scheme header colour in the customization; the header follows the palette through its base shade.

</deferred>

---

*Phase: 218-static-banner-and-settings-driven-top-bar*
*Context gathered: 2026-12-12*
