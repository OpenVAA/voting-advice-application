---
created: 2026-12-22
title: Audit every z-index and define semantic stacking levels
area: apps/frontend (components, layouts, admin), packages/app-shared (Tailwind theme)
severity: follow-up
source: Nuorten vaalikone UAT — a question heading's term definition painted under the Likert choices and the Info button
files:
  - apps/frontend/src/lib/components/term/Term.svelte
  - apps/frontend/src/lib/dynamic-components/questionHeading/QuestionHeading.svelte
  - apps/frontend/src/lib/components/select/Select.svelte
  - apps/frontend/src/lib/components/alert/Alert.svelte
  - apps/frontend/src/lib/components/modal/drawer/Drawer.svelte
  - apps/frontend/src/lib/components/modal/drawerHost/DrawerHost.svelte
  - apps/frontend/src/lib/components/video/
  - apps/frontend/src/lib/components/ranking/sortable.svelte.ts
  - apps/frontend/src/lib/admin/
tags: [frontend, css, stacking, follow-up]
keywords: [z-index, stacking-context, view-transition-name, popover, tooltip, top-layer]
---

## Problem

The frontend sets stacking order with ad-hoc Tailwind numbers: about twenty uses of `z-0`, `z-1`, `z-10`, `z-20`, `z-30` and `z-50`, each chosen locally. Nothing says which level a tooltip, a dropdown, a sticky bar, a toast or a drag ghost belongs on. Stacking contexts are created implicitly, too: every element with a `view-transition-name` (nine components) is one, and so is any `relative` element given a z-index. A popup's `z-10` then only ranks it inside its own context.

The defect that surfaced this: `Term`'s definition popup (`z-10`) sat inside `QuestionHeading`, which is `relative` with a `view-transition-name` and no z-index. The answer choices and the Info button come after it in the DOM and are positioned, so they painted over the definition. The fix lifted the heading (`relative z-10`), which is local, not systemic.

## Suggested direction

- Inventory every `z-*` utility, inline `z-index`, and implicit stacking context (`view-transition-name`, `transform`, `opacity` < 1, `isolate`, `position: sticky/fixed`) in `apps/frontend/src`.
- Define named levels in the Tailwind theme (e.g. `z-raised`, `z-sticky`, `z-dropdown`, `z-popover`, `z-overlay`, `z-toast`, `z-drag`) with one documented order. Replace every numeric use.
- Consider moving floating content (term definitions, select menus, share menu) to the top layer with the Popover API, so it escapes every ancestor stacking context regardless of levels. Keep the View Transition invariant in `apps/frontend/src/lib/utils/viewTransition.ts` in mind: top-layer content and named transitions interact.
- Add a guard (lint rule or grep test) that refuses a numeric `z-` utility outside the theme.
- Check light and dark, the voter, contestant and admin apps, and both open and closed drawers and modals.
