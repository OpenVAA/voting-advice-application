---
created: 2026-11-28T00:00:00.000Z
title: Contestant app UI fixes for the next milestone
area: ui
severity: major
milestone: next
files:
  - apps/frontend/src/lib/components/input/
  - apps/frontend/src/lib/contestant/components/
  - apps/frontend/src/routes/contestant/
  - apps/frontend/src/lib/layouts/
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "contestant"
  type: "ux"
  type2: "bug"
  size: L
  prod_risk: M
  user_visible: yes
  needs_decision: yes
  possibly_stale: no
  worked_on_elsewhere: "adj v2.20:BAR-01"
  note: "top bar/banner items overlap v2.20 BAR-01/FRONT-04; privacy popup info button broken"
---

## Problem

The operator wants a contestant-app UI pass in the next milestone, made up of five items:

1. **Input labels and multilingual inputs.** Refactor how inputs carry their labels and how the multilingual (per-locale) inputs are built and laid out.
2. **Privacy popup info button.** The info button of the privacy popup is broken and must be fixed.
3. **UI audit of the whole contestant journey.** Walk every screen from registration onwards (registration, sign-in, set-password, home, profile, questions, nominations, settings, preview) at phone and desktop widths, in light and dark mode, and record every defect as a fix item.
4. **Placeholder banner graphics.** Replace the placeholder banner images.
5. **Top bar.** Refactor how the top bar handles its images, and its styling.

## Related todos (read beside this one; fold in or close as the milestone plans)

- `2026-10-09-175-input-row-gives-its-label-less-than-its-width.md`: the Input row's label/control width split (item 1).
- `2026-10-07-174.1-pre-registration-email-page-terms-form-not-opened-at-phone-width.md`: a phone-width gap in the registration journey (item 3).
- `2026-06-03-after-runes-update-check-stale-app-header-styling-banner-ima.md`: header styling and banner images after the runes migration (items 4 and 5).
- The phase 175–177 "states held by component cases and seen in no browser" and "reads the UI contract leaves to a person" todos: unexercised UI states the audit (item 3) should cover.

## Solution

TBD. Plan the work as one milestone phase, or a few, with the audit (item 3) first, so that its findings feed items 1, 2, 4 and 5. A UI-SPEC is likely warranted for the top bar and banner work. Every change keeps the WCAG 2.1 AA axe gate green and supports every locale.
