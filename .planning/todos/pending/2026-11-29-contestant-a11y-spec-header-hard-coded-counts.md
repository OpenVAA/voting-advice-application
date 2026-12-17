---
created: 2026-11-29
title: Drop the hard-coded scan counts from the contestant a11y spec header
area: tests
tags: [tests, a11y, docs, improvement]
keywords: [a11y-scan, contestant-a11y, docstring, counts, checklist]
source: "Phases 197-200 code review, IN-08"
files:
  - tests/tests/specs/a11y/contestant-a11y.spec.ts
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
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Quick win; header still says nineteen / 38 scans"
---

# Drop the hard-coded scan counts from the contestant a11y spec header

## Origin

Finding IN-08 (info) of the phases 197-200 code review, `.planning/workstreams/contestant-production/phases/200-accessible-component-patterns-and-scan-coverage/197-200-REVIEW.md`, filed as a todo on 2026-11-29 rather than fixed in the review-fix pass.

## Problem

The header says "Scans nineteen surfaces in both themes (38 scans)", and divergence 2 says "ALL NINETEEN dark twins". Both have to be edited by hand with every scan added. The code review checklist warns against exact counts that grow with the codebase; these are in a docstring rather than an assertion, so they only go stale.

## Solution

Drop the numbers, or derive them in a test from the route tables.
