---
created: 2026-12-10
title: "Portraits are cached for a year with immutable: decide how a deleted or replaced portrait leaves the CDN before launch"
area: deployment
severity: major
tags: [deployment, storage, cdn, personal-data, launch]
keywords: [portrait, cache-control, immutable, 31536000, smart-cdn, invalidation, STORED_IMAGE_CACHE_CONTROL, phase-210]
source: "Phase 207 code review WR-02 (207-REVIEW.md); routed to phase 210 by operator decision 207-15-A"
files:
  - packages/app-shared/src/data/schemas/storedImage.schema.ts
  - apps/frontend/src/lib/api/adapters/supabase/utils/entityImageUpload.ts
  - packages/dev-seed/src/supabaseAdminClient.ts
  - apps/docs/src/routes/(content)/developers-guide/deployment/hosted-settings/+page.md
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "frontend"
  app: "multiple"
  type: "privacy"
  size: S
  prod_risk: H
  user_visible: yes
  needs_decision: yes
  possibly_stale: maybe
  worked_on_elsewhere: "none"
  note: "Personal-data removal; needs policy decision; routed to phase 210, check if settled"
---

# Portraits are cached for a year with immutable: decide how a deleted or replaced portrait leaves the CDN

## Problem

Phase 207 uploads every portrait and its renditions with `Cache-Control: max-age=31536000, immutable`
(`STORED_IMAGE_CACHE_CONTROL`) under a fresh UUID path. That is safe for replacement as far as freshness goes, but not
for deletion: when a candidate removes or replaces a portrait, the old object is deleted, while its URL was already
published on the results page.

- On a CDN that does not invalidate on delete, the deleted photo stays served at its old URL for up to a year.
- Every browser that cached it keeps showing it for up to a year, whatever the CDN does.
- For candidate portraits this is a personal-data retention question: a candidate who withdraws a photo expects it
  gone.

Plan 207-15 documented this on the hosted-settings page (the Storage image transformations item) and changed no code.

## Decide in phase 210, before launch

One of:

1. **Rely on CDN invalidation.** Confirm on the production project that hosted Supabase's Smart CDN (Pro plan and
   above) is on and invalidates a deleted object; accept the browser-cache residue up to the lifetime, and say so in
   the Publishers' Guide where removing a portrait is described.
2. **Shorten the lifetime of originals** (for example `max-age=86400`), or of everything, so a launch day is still
   served from cache while a removed portrait disappears within a day. This is a change to
   `STORED_IMAGE_CACHE_CONTROL` and its tests (and the hosted-settings sentence); existing objects keep the lifetime
   they were uploaded with.

Either way, add a sentence to the Publishers' Guide about removing portraits.

## Done when

The production project's behaviour on delete is observed (a test object uploaded, fetched through the CDN, deleted and
fetched again) and the chosen option is recorded in phase 210's launch record.
