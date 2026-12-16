---
created: 2026-10-16T00:00:00.000Z
title: Check that the password each of three browsers suggests on the set-password view passes the rule list as suggested
area: apps/frontend - contestant entry flow (manual check)
severity: minor
source: Phase 178 (plan 178-23; item N-7 and the UI contract's backstop row on a browser's suggested password)
files:
  - apps/frontend/src/lib/contestant/components/passwordSetter/PasswordSetter.svelte
  - apps/frontend/src/lib/utils/password-validation/passwordValidation.ts
tags: [queued-v2.19, contestant, frontend, ui, improvement]
keywords: [manual-check, password-rules, browser, passwordrules, set-password]
resolves_phase: 206
milestone: v2.19
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "contestant"
  type: "test"
  type2: "ux"
  size: S
  prod_risk: M
  user_visible: yes
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "manual human check queued for v2.19 phase 206; registration could fail for real users"
---

## What to do

In three browsers (Chrome, Safari and Firefox), open the set-password view (a mailed sign-in link for an account with no password) and accept the browser's suggested password in the new-password field. Do the same on the reset page.

## What to look for

- The suggestion passes the rule list as suggested: at least 8 characters, an upper-case letter, a lower-case letter, a number and a symbol, and not containing the account's address.
- The field states the rules to the browser through `passwordrules` (`PasswordSetter`); check whether each browser honours it and what it suggests when it does not.
- The auth service requires 8 characters as well; a suggestion the rule list accepts is never refused by it.

Record each browser's version and one suggested password's shape (not the password itself). No automated test covers this.

## Status

- The phase 206 sitting's password part was skipped at the operator's decision (OD-206-10-1); no browser shape was recorded (`SITTING` null, `RECORDED_SHAPES` empty). A11Y-13 is Waived (OD-206-10-1).
- Since `011be2a88` the rule list asks only for length, and not the address; the publicly described suggestion shapes pass in the unit tests, as rows of the `test.each` in `apps/frontend/src/lib/utils/password-validation/passwordValidation.test.ts`; a recorded browser shape is added there as another row with a literal sample password.
- Reopening needs the shape recording of `.planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/206-WALK.md` § Browser-suggested passwords (Chrome, Firefox, Safari, a password manager; set-password and reset), with `SITTING` filled. This todo stays pending (operator ruling, 2026-12-08).

## Queued for v2.19 (operator, 2026-12-12)

Queued for milestone v2.19, the first production release of Akita, from the v2.18 close (`v2.18-MILESTONE-AUDIT.md`).
