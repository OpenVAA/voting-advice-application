---
created: 2026-11-28
title: Make theme colors and font runtime-configurable
area: frontend
tags: [frontend, app-shared, ui, feat]
keywords: [theme-colors, fonts, dynamic-settings, css-variables, branding]
source: "GitHub issue #844"
github_issues: [844]
resolves_phase: 219
files:
  - packages/app-shared/src/settings/staticSettings.ts
  - packages/app-shared/src/settings/staticSettings.type.ts
  - packages/app-shared/src/settings/dynamicSettings.type.ts
  - apps/frontend/src/lib/utils/color/ensureColors.ts
  - apps/frontend/src/routes/+layout.svelte
  - apps/frontend/src/app.css
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "app-shared"
  app: "all"
  type: "feature"
  size: L
  prod_risk: M
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "v2.20:BRAND-01"
  note: "Claimed by v2.20 THEME/BRAND requirements; close when v2.20 lands"
---

# Make theme colors and font runtime-configurable

## Origin

Converted from GitHub issue [#844 feat: dynamic color and font settings](https://github.com/openvaa/voting-advice-application/issues/844) on 2026-11-28.

## Problem

Theme colors (light and dark) and the font are defined in `StaticSettings` (`packages/app-shared/src/settings/staticSettings.ts`), so rebranding an instance requires a code change and rebuild. The DaisyUI themes themselves are hard-coded in `apps/frontend/src/app.css` (the `--color-*` variables of the light and dark themes); `StaticSettings.colors` carries the same values but feeds only the `theme-color` meta tags in the root layout (`apps/frontend/src/routes/+layout.svelte`) and the contrast background in `apps/frontend/src/lib/utils/color/ensureColors.ts`. The two copies must be unified as part of this work.

## Solution

Move colors/font to `DynamicSettings` (stored in the DB app settings) with the static values as defaults. Emit them as `:root` CSS custom properties in the root layout (SSR, to avoid a flash), have the DaisyUI/Tailwind theme reference the variables, and let `ensureColors` read the merged settings. Load the font URL from settings in `<svelte:head>`. Admin editing can come later.

## Resolution

**Closed 2026-12-14**: resolved by v2.20 Phase 219 (runtime per-project branding). The colours and the font did not move to `DynamicSettings`: they are stored per project as the `theme`, `font` and `favicon` members of `app_settings.customization`, next to the logo and posters, with the static settings as the fallback. The two copies the problem names are unified: `deriveTheme` derives the palette from the same inputs for the build (written into `app.css` by the instance theme plugin, Phase 217) and for a stored theme, and both go through one variable map, `THEME_VARIABLES`.

- 219-02 (`63013b8f1`, `6fc9cde6f`, `e5fdafbc4`): the stored `theme`, `font` and `favicon` schemas, `validateStoredCustomization` (schema plus contrast) for writers, and the size-matched fallback face.
- 219-03 (`9713d9cfb`): `get_public_app_settings` answers the branding subset for a closed project, migration 00033.
- 219-04 (`5f3301ef6`, `c523f05ef`): the data provider resolves the font, derives the theme and drops and logs a failing one alone.
- 219-05 (`fb2722169`, `6fdce0860`, `a98bd7f51`): font metrics read at write time, the branding asset set and the admin-client storage methods.
- 219-06 (`3fcfe434a`, `60fa2e742`): `ProjectTheme` emits the theme and font as an inline `<style id="project-theme">` in the server-rendered head, with the `theme-color` metas and the favicon.
- 219-07 (`3d9293bc8`, `8e24b786b`, `344913812`): `AppLogo` picks its light or dark file by `prefers-color-scheme`; `ensureColors` and the entity colours adjust against the project's own palette.
- 219-08 (`9e2dd7b4f`, `d4fe5ccaf`): the dev-seed writer validates and writes a template's customization; the `perm-branding` template.
- 219-09 (`99090e502`, `898baae2d`, `48eb8127c`, `161a37952`): the `perm-branding` E2E triad and the closed project's branded entry screens.
- 219-10: the developers' Branding docs (third-party stylesheet opt-in, hosted CORS check, Content-Security-Policy note).

Admin editing is still out of scope: the Admin App has no customization editor.
