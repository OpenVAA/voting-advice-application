---
created: 2026-11-28
title: Add a lightbox for full-size portraits
area: frontend
tags: [voter, contestant, frontend, ui, feat]
keywords: [lightbox, avatar, image-zoom, modal, portrait]
source: "GitHub issue #435"
github_issues: [435]
files:
  - apps/frontend/src/lib/components/avatar/Avatar.svelte
  - apps/frontend/src/lib/components/modal/Modal.svelte
  - apps/frontend/src/lib/components/image/Image.svelte
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "voter+contestant"
  type: "feature"
  type2: "a11y"
  size: S
  prod_risk: L
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "nice-to-have on existing Modal platform"
---

# Add a lightbox for full-size portraits

## Origin

Converted from GitHub issue [#435 Feat: Lightbox component for zooming in on photos](https://github.com/openvaa/voting-advice-application/issues/435) on 2026-11-28.

## Problem

`Avatar` (`apps/frontend/src/lib/components/avatar/Avatar.svelte`) with `linkFullImage` opens the full-size portrait as a link in a new tab. A lightbox inside the app would be nicer and keeps the user in context.

## Solution

Build a `Lightbox` on top of the existing `Modal`/dialog platform (`components/modal`), with keyboard close, focus return, alt text and reduced-motion handling (axe-clean). Use it from `Avatar` when `linkFullImage` is set; keep the link as no-JS fallback.
