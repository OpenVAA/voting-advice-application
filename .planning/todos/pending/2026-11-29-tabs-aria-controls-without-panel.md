---
created: 2026-11-29
title: Let a Tabs consumer without a panel opt out of aria-controls
area: frontend
tags: [queued-v2.19, frontend, components, a11y, improvement]
keywords: [tabs, aria-controls, tabpanel, axe, aria-valid-attr-value]
source: "Phases 197-200 code review, IN-04"
files:
  - apps/frontend/src/lib/components/tabs/Tabs.svelte
  - apps/frontend/src/lib/components/tabs/Tabs.type.ts
milestone: v2.19
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "none"
  type: "a11y"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Latent only (both consumers have panels); queued v2.19"
---

# Let a Tabs consumer without a panel opt out of aria-controls

## Origin

Finding IN-04 (info) of the phases 197-200 code review, `.planning/workstreams/contestant-production/phases/200-accessible-component-patterns-and-scan-coverage/197-200-REVIEW.md`, filed as a todo on 2026-11-29 rather than fixed in the review-fix pass.

## Problem

Every tab points `aria-controls` at `${baseId}-panel`, but that panel exists only when the consumer spreads `tabPanelAttributes`. The two current consumers (the results layout and `EntityDetails`) do. A future consumer that does not would produce an axe `aria-valid-attr-value` violation. The requirement is documented in the component docstring, but nothing enforces it.

## Solution

Accept an opt-out prop, for example `controlsPanel = true`, that drops `aria-controls` when false; or state in the `@component` docs that a panel is required for the axe gate, and regenerate the component docs.

## Queued for v2.19 (operator, 2026-12-12)

Queued for milestone v2.19, the first production release of Akita, from the v2.18 close (`v2.18-MILESTONE-AUDIT.md`).
