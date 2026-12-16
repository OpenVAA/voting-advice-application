---
created: 2026-11-28
title: Respect constituency sort_order in ConstituencySelector
area: frontend
tags: [voter, contestant, frontend, data, ui, improvement]
keywords: [constituency-selector, sort-order, ordering, alphabetical, constituencies]
source: "GitHub issue #767"
github_issues: [767]
files:
  - apps/frontend/src/lib/components/constituencySelector/MultiConstituencySelector.svelte
  - apps/frontend/src/lib/components/constituencySelector/SingleGroupConstituencySelector.svelte
  - apps/frontend/src/lib/components/constituencySelector/ConstituencySelector.svelte
  - packages/data/src/core/dataObject.ts
  - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts
resolves_phase: 252
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "voter+contestant"
  type: "bug"
  type2: "ux"
  size: XS
  prod_risk: M
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "quick win; admin-set order currently ignored"
---

# Respect constituency sort_order in ConstituencySelector

## Origin

Converted from GitHub issue [#767 feat: add `Constituency.order` in Strapi and use this to override alphabetical ordering in `ConstituencySelector`](https://github.com/openvaa/voting-advice-application/issues/767) on 2026-11-28.

## Problem

Constituencies carry an admin-set `sort_order` in Supabase (`apps/supabase/supabase/schema/101-elections.sql`), which the data provider maps to `DataObject.order` (`packages/supabase-types/src/column-map.ts`). But the constituency selectors ignore it: `MultiConstituencySelector.svelte` and `SingleGroupConstituencySelector.svelte` always sort alphabetically with `localeCompare` unless the `disableSorting` prop is set, and neither caller (`routes/(voters)/constituencies/+page.svelte`, the Contestant App nomination constituency editor) sets it. A publisher therefore cannot put, e.g., the most common constituency first or use a non-alphabetical canonical order.

## Solution

Sort by `order` first (objects with an explicit order before those with `Infinity`), then alphabetically with locale-aware, accent-insensitive comparison (`Intl.Collator(locale, { sensitivity: 'base' })`) as the tiebreaker. Consider moving the comparison into `@openvaa/data` (e.g. a shared `compareByOrderThenName`) so other selectors reuse it. Keep `disableSorting` for callers that pre-sort.

## Resolution (phase 252, 2026-12-14)

252-03, `a4fe1028f`. One comparator, `byOrderThenName` in `apps/frontend/src/lib/utils/sorting.ts`: `order` first (an explicit order before `Infinity`), then `byName`'s collator, then id. `MultiConstituencySelector` and `SingleGroupConstituencySelector` both use it; `disableSorting` is kept.

Red, then green: `sorting.test.ts` failed at load at HEAD and `MultiConstituencySelector.svelte.test.ts` got `[Alpha, Beta, Gamma]` for `[Beta, Gamma, Alpha]`; after, 8/8. Moving the comparator into `@openvaa/data` is left for later; it is not needed for the fix.
