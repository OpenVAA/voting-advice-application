---
created: 2026-10-16T00:00:00.000Z
title: Check whether a form control's edge on the shaded page meets the 3:1 contrast a component boundary needs
area: apps/frontend - styling / a11y (manual check)
severity: minor
source: Phase 178 (plan 178-23; item N-8 of 178-UI-SPEC.md, raised and not fixed)
files:
  - apps/frontend/src/app.css
  - packages/app-shared/src/settings/staticSettings.ts
tags: [contestant, frontend, ui, improvement]
keywords: [a11y, contrast, wcag, form-controls, theme]
resolves_phase: 200
completed: 2026-11-29
resolved: 2026-11-29
---

## Problem

On the entry screens' shaded page the controls' fill against the page computes to about 1.25:1, and DaisyUI's input border is drawn at 20 % opacity. WCAG 2.1 SC 1.4.11 asks 3:1 for the visual boundary of a control that is identified only by it. axe does not test this, and the login screen had it before this phase. Every field has a visible label, which locates it; whether that is enough is the judgement to make.

## What to do

- Measure, in both themes, the contrast of each control's edge (border, or fill where there is no border) against the shaded page and against the white option blocks of the registration screen: the email and password fields, the code field, the radios.
- Decide with the operator whether to add a stronger boundary token in the theme; it would change every form of the application, not only the entry screens.

## What to look for

- Which of the boundary's parts carries the identification (border, fill, focus ring).
- The focus ring's own contrast, which is a separate requirement (2.4.7) and is not this item.

## Resolution

Every text-like control (Input rows, textareas, MultipleTextPart items, Select) draws a 1px edge in `--control-edge-color` (`var(--color-secondary)`) through the `.vaa-control-edge` utility in `apps/frontend/src/app.css` (plan 200-03). The edge is measured by computed contrast in both themes: on the shaded entry screens in `contestant-entry-scan` (the sign-in email and password fields, the registration code field and option radios; 4.60/4.72 and 5.74/6.25 after the change), and on the unshaded profile page in `contestant-a11y-scan` (`a profile field has an edge of at least 3:1 contrast in the light and the dark theme`, plan 200-04). The helper is `measureControlBoundaryContrast` in `tests/tests/utils/nonTextContrast.ts`. The visual acceptability of the edge in both themes is carried to Phase 206's manual sitting.
