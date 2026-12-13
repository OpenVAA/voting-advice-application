# Phase 219: Runtime Per-Project Branding - Context

**Gathered:** 2026-12-12
**Status:** Ready for planning (opens with a spike)

<domain>
## Phase Boundary

A project's colours, fonts, logos, favicon and posters, stored in `app_settings.customization`, reach the first SSR paint in both schemes through `deriveTheme` (Phase 217) and the shared variable map. Invalid or missing branding is refused on write and ignored on read, falling back to the static theme. There is a branded E2E dataset. BRAND-01..04 and BRAND-07. The phase opens with a spike that settles the SSR stylesheet layering (unlayered `:root` versus `:root:root`), CSS order in Vite dev and production, Supabase CORS for fonts, and whether `culori` is needed.

</domain>

<decisions>
## Implementation Decisions

### Validation (BRAND-04)
- **D-01:** Validation lives in the app. The strict `StoredCustomizationSchema` gains a `theme` member (the 217 input shape: per-scheme inputs, optional `tint`, `overrides`) plus a `font` member and the image members. Every app write path (bulk import, dev-seed, and the Phase 220 editor) runs Zod plus the `deriveTheme` contrast check and refuses on failure, naming the pair. The existing RLS stays. **No DB-side validator and no migration.**
- **D-02:** On read, a theme that fails the schema or the contrast check is ignored: the provider drops `theme`, logs it, and the build-time static theme applies. The rest of the customization still loads.

### Fonts (BRAND-02)
- **D-03:** Two ways in:
  - (a) **woff2 uploads** to the `public-assets` bucket under the project prefix. The app generates the `@font-face` rules, a preload of the regular weight and a size-matched fallback (`size-adjust` and related metrics).
  - (b) **an https stylesheet URL**, which the project opts into explicitly. It is linked from `<svelte:head>`, and the docs say that it loads from a third-party host (GDPR) and that uploads are the privacy-preserving default.
  - A customization gives one or the other, never both, and the schema enforces it.
  - **Roadmap SC2 and BRAND-02 were amended:** "no third-party request" holds for uploads, and a URL is a documented opt-in.
- **D-04:** An upload needs weights 400 and 700; italics are optional. A single variable woff2 covering 400-700 is also accepted. The schema rejects an upload set without both weights (unless it is variable). This matches the 400/700 scale settled in Phase 217.

### Logos, favicon, posters (BRAND-03)
- **D-05:** Dark variants are optional. Without one, the light asset is used in both schemes. Where a pair exists, the choice is made in CSS or `<picture media="(prefers-color-scheme: dark)">`, never from `darkMode.current`.
- **D-06:** The header carries no image or per-scheme colour (Phase 218 D-04/D-06). Its background follows the palette through its named base shade, so this phase adds no header branding beyond the palette. ARCHITECTURE's `customization.theme.header` is superseded.

### Carried in
- `theme-color` meta from the resolved base-300 per scheme. `ensureColors` takes the project's resolved base-300 (deferred from 217).
- `ResolvedTheme` stays plain serialisable data. The theme is emitted from the root layout `<svelte:head>` (ARCHITECTURE's choice); the spike confirms the selector specificity.
- The branded E2E dataset (BRAND-07) uses a non-default brand with both logo variants, an uploaded font and a dark scheme. axe is run in light and dark, and the default-brand baselines are unchanged.

### Claude's Discretion
- The spike design, the `culori` decision (default: none), the fallback-metric computation, and the exact schema member names.

### Folded Todos
- `.planning/todos/pending/2026-11-28-runtime-theme-colors-and-font.md` (#844): resolved by this phase.


### Decisions after research (2026-12-13)
- **Pre-launch branding is in scope (overrides "no migration" for this one change):** the contestant and admin entry screens of a project that is not yet open to voters are branded too. A new appended migration extends `get_public_app_settings` to also return the validated branding subset (theme, font, favicon, logos), so anon can read it before `project_open_for_voters`. It needs a pgTAP test and `yarn db:types`/`yarn db:lint:sql`.
- **`theme-color` follows the header's shade:** the meta tag uses `appSettings.header.background` (218's setting, default `base-300`), not a fixed base-300.
- **E2E brand font:** reuse the Inter bytes uploaded under a new family name. No new font binary in the repo, and the test checks that the declared family loads from storage.

</decisions>

<canonical_refs>
## Canonical References

- `.planning/workstreams/voter-production/ROADMAP.md` § Phase 219 (SC2 amended)
- `.planning/workstreams/voter-production/REQUIREMENTS.md`: BRAND-01..04 and BRAND-07 (BRAND-02 amended)
- `.planning/workstreams/voter-production/phases/217-theme-derivation-foundation/217-CONTEXT.md`, `217-RESEARCH.md`, and the `217-0*-PLAN.md` files: `deriveTheme`, `THEME_VARIABLES`, the input schema, `STATIC_THEME`
- `.planning/workstreams/voter-production/phases/218-static-banner-and-settings-driven-top-bar/218-CONTEXT.md`: header decisions
- `.planning/workstreams/voter-production/research/ARCHITECTURE.md`: the branding pipeline, `ProjectTheme`, the specificity rule and the data flow (minus the header-theme part)
- `.planning/workstreams/voter-production/research/STACK.md`, `research/PITFALLS.md`: fonts, GDPR, the layering pitfalls
- `packages/app-shared/src/data/schemas/storedCustomization.schema.ts`; `apps/frontend/src/lib/api/adapters/supabase/supabaseDataProvider.ts` (`_getAppCustomization`); `apps/frontend/src/routes/+layout.ts`, `+layout.svelte`

</canonical_refs>

<code_context>
## Existing Code Insights

- The customization is awaited first in `routes/+layout.ts:30` and folded into AppContext synchronously, so it is SSR-correct today for logos and posters.
- The `public-assets` bucket and `parseStoredImage` already turn storage paths into URLs.

</code_context>

<specifics>
## Specific Ideas

- The stylesheet-URL path exists for deployers' convenience; uploads stay the recommended path in the docs.

</specifics>

<deferred>
## Deferred Ideas

None new.

</deferred>

---

*Phase: 219-runtime-per-project-branding*
*Context gathered: 2026-12-12*
