---
created: 2026-12-09
title: 'A11Y-08 row C.19 (CI1''s "Use a different address" pressed by mistake) was not walked on staging'
area: frontend
severity: minor
requirement: A11Y-08
milestone: v2.19
tags: [queued-v2.19, deferred-v2.19, frontend, accessibility, staging, identity-provider, a11y-08]
keywords: [a11y-08, c.19, staging-walk, screen-reader, identity-provider, phone-width]
source: "Phase 207 plan 207-09 session 1 (evidence/207-09-session-1.md), carried from Phase 206 (206-13, evidence/206-13-carry.md F-02)"
files:
  - .planning/workstreams/contestant-production/phases/206-candidate-flow-sign-off-language-fit-and-accessibility/evidence/206-13-carry.md
  - .planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-session-1-guide.md
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "contestant"
  type: "a11y"
  type2: "test"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Manual staging walk; batch with C.16-C.18"
---

# A11Y-08 row C.19 (CI1's "Use a different address" pressed by mistake) was not walked on staging

## Row

- **Requirement:** A11Y-08.
- **Row:** C.19. CI1 with a pending address: press "Use a different address" by mistake.
- **Source:** 179 UAT 4.
- **Expected:** The one-way switch is acceptable, with Log out or a new address as the way out.

## Outcome at 207-09

Recorded in the operator's session-1 record, 2026-12-09:

```
ROW C.19=not walked: environment operator decision 2026-12-09: mark as not walked (unattended sitting; no screen reader or phone)
```

Session 1 ran unattended. Nobody was at a screen reader or a phone with the identity provider's staging test
identities.

## What is already pinned locally

The local E2E coverage of this row is mapped by test title in `206-13-carry.md` § C.19. What no test can show is a
person's judgement on the served staging build, through the provider's real test environment. That judgement is
whether the one-way switch is acceptable to a person who pressed it by mistake.

## To close

Walk the row on staging as `207-session-1-guide.md` § Phase 206's staging rows says:

- with the provider's test identities;
- in fi and en;
- by keyboard and with a screen reader;
- in the light and dark theme;
- at phone and desktop width.

Record `ROW C.19=<pass|finding> <note>`. A finding becomes its own fix. This todo does not reopen phase 206.

## Deferred to v2.19 (operator, 2026-12-12)

The operator deferred this walk to milestone v2.19: some of these identity-provider surfaces have already been addressed in v2.19 work, so the row is walked there, against the v2.19 screens. Phase 206 carries this as an accepted override of A11Y-08 (`206-VERIFICATION.md`).

## Queued for v2.19 (operator, 2026-12-12)

Queued for milestone v2.19, the first production release of Akita, from the v2.18 close (`v2.18-MILESTONE-AUDIT.md`).
