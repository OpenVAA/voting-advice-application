---
title: Conformance probe has no check of the storage buckets' policies
priority: medium
source: Phase 184 verification (2026-11-12); deployment workstream deferred-items.md (operator deferred it 2026-11-11)
tags: [supabase, infra, tests, improvement]
keywords: [conformance-probe, storage-policies, buckets, hosted-supabase]
completed: 2026-12-02
status: completed
---

`infra/scripts/probe-hosted.mjs` checks that each bucket is served (`storage.buckets`) but no check reads the
`storage.objects` policies the migration creates. In 184-19 the probe passed all 22 checks after a bucket fault's
revert while the seven `private-assets` policies were missing; only the drift check saw it. (That the dashboard's
bucket delete dropped them is UNCONFIRMED.) Add a `storage.policies` catalog check comparing the served policy
names per bucket with the migration's, with a fault step that removes one, and an offline unit test. Details:
`.planning/workstreams/deployment/phases/184-hosted-supabase-measurement-and-conformance-probe/deferred-items.md`.

## Resolution (2026-12-02, phase 190.1.1, workstream deployment)

Plan 190.1.1-03 added the `storage.policies` check to the probe's registry (`CHECKS` now 23 entries), right after
`storage.buckets`. `readExpected` reads the `storage.objects` policies the migrations leave, each with its bucket
(15 at HEAD: 7 on `private-assets`, 8 on `public-assets`); the one catalog query also answers the served names from
`pg_policies` (names only), and an answer without a list of names is could-not-run. A missing policy is named
under its bucket, a served one no migration creates as unexpected.

Seen red first: the new unit tests failed before the implementation (`TDD_RED_EXIT=1`), then passed (119 tests,
from 108). On the local catalog, the names read inside a `BEGIN` / `DROP POLICY "entity_insert_private_assets"` /
`ROLLBACK` session gave `FAIL storage.policies: missing on private-assets: entity_insert_private_assets`, and the
untouched catalog `PASS storage.policies`. Evidence:
`.planning/workstreams/deployment/phases/190.1.1-address-tech-debt/evidence/190.1.1-03-probe-and-seed.md`.

The first hosted read of the check (a full `probe-hosted.mjs` run against staging, 23 lines) is left to the phase's
final wave.
