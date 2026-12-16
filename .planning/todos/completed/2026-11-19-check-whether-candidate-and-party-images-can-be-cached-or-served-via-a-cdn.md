---
created: 2026-11-19T18:20:00.000Z
title: Check whether candidate and party images can be cached or served via a CDN
area: infra
severity: minor
source: Phase 188, plan 188-18 (evidence/188-18-load-check.md, evidence/188-18-load-summary.json); captured by the operator
owner: a later phase, not planned yet (the renditions change)
files:
  - infra/modules/frontend-service/
  - infra/scripts/load-check/staging-journey.json
  - apps/frontend/src/lib/api/adapters/supabase/
tags: [voter, frontend, infra, improvement]
keywords: [images, cdn, storage-egress, cache-control, cloudfront]
resolves_phase: 207
resolved: 2026-12-09
resolution: "done in phase 207 (PERF-04): portraits are served as 100 px renditions with a one-year immutable lifetime on new uploads. Staging session 1 (evidence/207-09-session-1.md, build a04debaf8) shows RENDER_STATUS=200:50, CDN_STATUS_P2=HIT:50, CACHE_CONTROL_NEW_UPLOAD=public, max-age=31536000, immutable, and 1,816,349 B a voter journey (storage 158,900 B) against 188-18's 30,277,970 B."
---

## Problem

In 188-18's load run on staging (2026-11-19, build a7003b490), each recorded voter journey made 50 public-storage reads of candidate and party portraits straight from Supabase storage (`cofbsatfrdysyphajsky`), about 30 MB a journey. 387 journeys received 11.72 GB, roughly ten times the 1 GB the step plan estimated. The figure (40 journeys a minute, a lower bound) was not limited by it, but the storage egress grows with every voter and is the bulk of the load on the hosted project.

## Solution

**Decided 2026-12-02 (phase 190.1.1, plan 14, D-D4): `D4_DECISION=renditions`.** Serve each portrait at the size it is shown, through Supabase's storage render endpoint. Keep Supabase's CDN, and do not front the bucket with CloudFront. No serving change was made in phase 190.1.1. Evidence: `.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-14-storage-cache.md`, measured by `evidence/190.1.1-14-storage-cache-measure.sh` against build `7606231259a18ab047cf2f1d41b9c5faec89dd03`.

The measured figures:

- **Bytes.** One journey's 50 portrait reads weigh 28,547,057 bytes (`JOURNEY_BYTES_P1`), with a median of 557,047 bytes an object. The voter app shows each portrait in a 50 px box (`Avatar`, 44 px for sub-cards).
- **Caching.** Supabase's Smart CDN already caches the portraits: the second pass, about 90 s after each object's first read, was `HIT` for all 50 objects (`CDN_STATUS_P2=HIT:50`). Browsers may cache for an hour (`Cache-Control: public, max-age=3600`, the upload's own `cacheControl: '3600'`).
- **Renditions.** The render endpoint answers on the hosted project (`RENDER_STATUS=200:10`), with a median of 3,373 bytes at 100 px. That cuts a journey's portraits from 28.5 MB to about 0.17 MB, 99.4 % less.
- **Cost per 1,000 journeys over quota, prices read 2026-12-02.** `keep` is 0.86 USD (cached egress at 0.03 USD/GB). `renditions` is 0.005 USD, plus 5 USD a month per started 1,000 distinct portraits over 100. CloudFront in front of the originals is about 2.49 USD (0.085 USD/GB after its 1 TB free allowance). CloudFront adds a second CDN at a higher per-GB price and needs a second origin, a path behaviour and a new URL builder, for no saving that renditions do not already give.

**The change, as a later phase's work.** In `parseStoredImage` (`apps/frontend/src/lib/api/adapters/supabase/utils/storageUrl.ts`), fill `image.formats.thumbnail` with the render URL (`/storage/v1/render/image/public/public-assets/<path>?width=100&height=100&resize=cover`, and its dark variant), so that `Avatar`'s existing `format="thumbnail"` request uses it. Keep `url` as the original for the "show full image" link. Raise the upload's `cacheControl` in `supabaseDataWriter.ts` to a long immutable lifetime: every upload goes to a fresh UUID path, so no object changes under its URL. Then re-record the staging journey and re-measure with the load check (`infra/scripts/load-check.sh`) and the render step of `190.1.1-14-storage-cache-measure.sh`. This todo stays open until that phase lands. Phase 190.1.1's last plan carries it over to that phase.

## Carried over (2026-12-02, phase 190.1.1 plan 28)

The check this todo asked for is made and decided (`D4_DECISION=renditions`). What stays open is the serving change described
above, which belongs to a later phase that has not been planned. Phase 190.1.1 changed no serving (decision D-D4).

## Resolution (2026-12-09)

Phase 207 made the change this todo describes (plans 207-01 and 207-02). Phase 207's operator session 1 measured it on staging on
2026-12-09, at build `a04debaf8`; see `.planning/workstreams/contestant-production/phases/207-portrait-caching-and-election-scale-load/evidence/207-09-session-1.md`.

- **Renditions.** All 50 render URLs of the voter journey answered 200, at about 3 KB each.
- **CDN.** The second pass was `HIT:50`.
- **New uploads.** A new upload and its rendition carry `public, max-age=31536000, immutable`.
- **Egress.** A voter journey received 1,816,349 B, 6.0 % of 188-18's 30,277,970 B. Its storage part was 158,900 B.

Existing objects keep `max-age=3600`: no backfill was made, by design.
