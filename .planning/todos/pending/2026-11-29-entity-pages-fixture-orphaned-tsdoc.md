---
created: 2026-11-29
title: Move questionIdOf above expectUrlOfEntity's TSDoc in the entity pages fixture
area: tests
tags: [contestant, tests, docs, improvement]
keywords: [tsdoc, fixtures, entity-pages, orphaned-doc]
source: "Phases 197-200 code review, IN-01"
files:
  - tests/tests/fixtures/contestant/contestantEntityPages.fixture.ts
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "e2e"
  app: "none"
  type: "docs"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: yes
  worked_on_elsewhere: "none"
  note: "expectUrlOfEntity no longer in the fixture; questionIdOf has its own doc; close"
---

# Move questionIdOf above expectUrlOfEntity's TSDoc in the entity pages fixture

## Origin

Finding IN-01 (info) of the phases 197-200 code review, `.planning/workstreams/contestant-production/phases/200-accessible-component-patterns-and-scan-coverage/197-200-REVIEW.md`, filed as a todo on 2026-11-29 rather than fixed in the review-fix pass.

## Problem

`questionIdOf` was inserted between `expectUrlOfEntity`'s TSDoc ("Assert that the URL is `pattern`..., @param timeout") and the function itself (around lines 55-73). `expectUrlOfEntity` lost its doc, and two consecutive doc blocks now sit on `questionIdOf`.

## Solution

Move `questionIdOf` and its own doc block above the `expectUrlOfEntity` doc block, so each function carries its own TSDoc.
