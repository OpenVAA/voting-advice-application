---
title: Rename AdminWriter class to something more meaningful
priority: low
source: Phase 35 discussion (2026-03-22)
tags: [admin, frontend, improvement]
keywords: [admin-writer, rename, naming, adapters]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
---

The AdminWriter naming is awkward. Consider renaming to something that better reflects its purpose (question custom data operations, job management). Defer until after E2E tests are fully passing with Supabase backend.
