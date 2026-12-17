---
created: 2026-11-28
title: Add reusable dark-aware custom colour utilities
area: frontend
tags: [frontend, ui, improvement]
keywords: [custom-color, dark-mode, tailwind-utility, css-vars, entity-color]
source: "GitHub issue #754"
github_issues: [754]
files:
  - apps/frontend/src/app.css
  - apps/frontend/src/lib/components/icon/Icon.svelte
  - apps/frontend/src/lib/components/entityTag/EntityTag.svelte
  - apps/frontend/src/lib/components/electionTag/ElectionTag.svelte
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "all"
  type: "tech-debt"
  size: S
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "adj v2.20:THEME-04"
  note: "fold into v2.20 theming work"
---

# Add reusable dark-aware custom colour utilities

## Origin

Converted from GitHub issue [#754 refactor: create a reusable class for custom colors which handles dark and light mode](https://github.com/openvaa/voting-advice-application/issues/754) on 2026-11-28.

## Problem

Entity colours (parties etc.) come as a light and a dark variant. Each component that uses them (`Icon` with `customColor`/`customColorDark`, `EntityTag`, election tags, ...) sets its own CSS variables and dark-mode class logic, so the handling is duplicated.

## Solution

Define Tailwind 4 utilities in `app.css`, e.g. `@utility text-custom { color: var(--customColor); }` with a `dark:` variant reading `--customColorDark` (falling back to `--customColor`, or an inverted colour), plus `bg-custom` and `fill-custom`; components then only set the two variables. Keep colours passing `ensureColors`.
