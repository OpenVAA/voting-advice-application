---
created: 2026-10-16T00:00:00.000Z
title: Look at the entry flow's new sentences and its two long button labels at 320 px in da, et, fi, fr, lb and sv
area: apps/frontend - contestant entry flow (manual check)
severity: minor
source: Phase 178 (plan 178-23; the UI contract's two long-text backstop rows and item N-2; 178-22-SUMMARY.md § For a person)
files:
  - apps/frontend/messages
  - tests/tests/specs/contestant/contestant-entry-phone.spec.ts
tags: [contestant, frontend, ui, translations, improvement]
keywords: [manual-check, phone-width, locales, entry-flow, overflow]
resolves_phase: 206
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "contestant"
  type: "i18n"
  type2: "a11y"
  size: S
  prod_risk: M
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "manual human check, phase 206; reflow is a WCAG item"
---

## What to do

At 320 px wide (a phone, or a desktop browser's device mode), in each of `da`, `et`, `fi`, `fr`, `lb` and `sv`, open every screen of the entry flow: the login screen, the sign-in screen, the registration screen with each option open, the screen that asks for the address of a valid code, the code sign-in, the "email sent" screen (with a long address), forgot-password, the set-password view and the reset page.

## What to look for

- Every sentence, label, option name and button label renders without clipping or overlap, and the page does not widen.
- The long text buttons, "I have not set a password yet" and "Use another email address" in each locale, wrap inside the button (item N-2: `Button` is `flex-nowrap` and DaisyUI's `.btn` sets no `white-space`).
- The set-password form's main button while the password is not valid reads the whole sentence "The password does not meet the requirements above." (50 characters in English, more in French): does it wrap inside the button?
- Also seen by nobody yet: `ErrorMessage inline` centred under start-aligned labels; the forgot-password link announced as a button (`Button` with an `href` renders `role="button"`); the code sign-in's long refusal sentence; the login screen's footer placed last in its actions; the reset page's support button under the main button.

`contestant-entry-phone` measures these screens for overflow at 320 and 390 px in `en` only; the identity-provider panel at phone width is not measured (the base dataset does not allow that mode).

## Resolved parts

- **fi and sv, with en:** the entry flow's screens and the identity provider's views are measured at 320 px by phase 206's fit tests (`contestant-entry-phone` +39, `contestant-identity-provider` +4), green in the phase's full run `tests/e2e-runs/206-full` (`.planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-13-full-run.md`).
- **The forgot-password link announced as a button:** fixed by 206-12 (a `Button` with an `href` is a link; F-01).
- **da, et, fr and lb stay open.** This todo stays pending for them.
