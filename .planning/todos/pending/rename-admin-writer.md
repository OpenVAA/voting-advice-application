---
title: Rename AdminWriter class to something more meaningful
priority: low
source: Phase 35 discussion (2026-03-22)
tags: [admin, frontend, improvement]
keywords: [admin-writer, rename, naming, adapters]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "admin"
  type: "tech-debt"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: yes
  possibly_stale: no
  worked_on_elsewhere: "adj v2.21:EDIT-04"
  note: "Still referenced in admin jobs code; do while v2.21 touches admin server code"
---

The AdminWriter naming is awkward. Consider renaming to something that better reflects its purpose (question custom data operations, job management). Defer until after E2E tests are fully passing with Supabase backend.
