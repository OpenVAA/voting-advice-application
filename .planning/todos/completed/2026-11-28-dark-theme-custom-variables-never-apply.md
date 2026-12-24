---
created: "2026-11-28T00:00:00.000Z"
title: The dark-theme custom variables in app.css never apply
area: frontend
files:
  - apps/frontend/src/app.css
tags: [frontend, theme, dark-mode, css, a11y]
keywords: [data-theme, prefers-color-scheme, line-color, progress-color, daisyui-prefersdark]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "all"
  type: "bug"
  type2: "a11y"
  size: XS
  prod_risk: M
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "v2.20:THEME-04"
  note: "referenced by v2.20; still unfixed ([data-theme=dark] block present)"
---

## Problem

`apps/frontend/src/app.css` defines the app's custom non-DaisyUI variables per theme in two blocks: `:root, [data-theme='light'] { … }` and `[data-theme='dark'] { … }`. The dark block (`--line-color: #262626`, `--progress-color`, `--progress-label-color`) never applies. No code in `apps/frontend/src` sets a `data-theme` attribute; the DaisyUI dark theme is selected by `prefers-color-scheme` alone (the built CSS carries it under `@media (prefers-color-scheme: dark) { :root:not([data-theme]) { … } }`, the `prefersdark` theme). So in the dark theme the dividers drawn in `--line-color` keep the light value `#d9d9d9` on a near-black page.

Found while planning the control-edge token of phase 200: that token (`--control-edge-color`) was derived from `--color-secondary` precisely so it would not depend on this block.

## Solution direction

Move the dark values under the selector DaisyUI itself uses, e.g.

```css
@media (prefers-color-scheme: dark) {
  :root:not([data-theme]) {
    --line-color: #262626;
    --progress-color: var(--color-neutral);
    --progress-label-color: var(--color-neutral);
  }
}
```

keeping `[data-theme='dark']` too if an explicit theme attribute is ever introduced. Then check every divider and progress bar drawn in these variables app-wide in the dark theme (voter and contestant apps, `voter-dark-mode` E2E project), since `--line-color` would visibly change from `#d9d9d9` to `#262626` there.
