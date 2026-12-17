---
created: 2026-11-28
title: Make theme colors and font runtime-configurable
area: frontend
tags: [frontend, app-shared, ui, feat]
keywords: [theme-colors, fonts, dynamic-settings, css-variables, branding]
source: "GitHub issue #844"
github_issues: [844]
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
