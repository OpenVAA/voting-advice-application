---
created: 2026-08-26T19:30:00.000Z
title: e2e/base declares externalIdPrefix '' — one foreign candidate would rotate all 30 portrait assignments
area: testing / dev-seed
severity: minor
source: Phase 146 (.planning/debug/seed-determinism-across-resets.md, evidence T-140)
files:
  - packages/dev-seed/src/supabaseAdminClient.ts
  - packages/dev-seed/src/writer.ts
resolves_phase: 253
tags: [dev-seed, tests, improvement]
keywords: [external-id-prefix, portraits, determinism, e2e-base, seed]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "dev-seed"
  app: "none"
  type: "test"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Latent determinism hazard for screenshot tests"
---

## Problem

An observation with a sharp edge, **not a live defect**.

The `e2e/base` template declares `externalIdPrefix: ''`. That flows
`writer.write(rows, '')` -> `uploadPortraits('')` -> `selectCandidatesForPortraitUpload('')`, whose
query becomes `.like('external_id', '%')` — matching **every** non-NULL `external_id` in the
project, not just the template's own rows.

Portrait assignment is `portraitFiles[i % portraitFiles.length]` over the returned candidate list,
ordered by `external_id`. With 30 candidates and 30 portrait files that is a **bijection**, so it is
maximally sensitive to the list changing: a single foreign candidate whose `external_id` sorts
before `test-` shifts every index by one and **rotates all 30 portrait assignments**. Every
candidate photograph in the dataset would change at once — which is precisely how the visual gate
would notice, and precisely the kind of whole-dataset churn that gets misread as a seed
non-determinism bug (it was, in Phase 146; see D-146-DEF-1, refuted).

**It cannot fire on a clean database**, and the dataset freshness probe warns when it would. That is
why this is filed rather than fixed.

## Solution

Make the selection identity-based rather than prefix-globbed when the prefix is empty: either
require a non-empty `externalIdPrefix` for templates that upload portraits, or select the exact
`external_id` set the template just wrote instead of re-querying by `LIKE`. The second is the
stronger fix — it removes the dependence on what else happens to be in the project entirely.

## Evidence

`.planning/debug/seed-determinism-across-resets.md` — the bijection argument, the confirming
experiment, and the reason it did not explain the variance actually observed (a 291x17 focus-state
band, fixed test-only in `2df2d0b28`).

## Resolution (phase 253, 2026-12-14)

253-02, `dcdd00ad6` (red) and `7a4242ffc` (green). The hazard is closed in the writer, not in the template: the portrait pass assigns portraits only to the candidates the current write sent, identified by the `external_id`s of `bulkData.candidates` (`writtenExternalIds`), and drops every other selected row before it indexes. The selection keeps its `project_id` filter, prefix `LIKE` and `external_id` order, so a clean database gets byte-identical assignments.

The template's prefix stays `''`: every generator prepends the prefix to a fixed row's `external_id`, so a non-empty prefix means rewriting about a hundred fixed ids in `e2e/base.ts`, which v2.20 also changes. With the writer fix a foreign candidate can no longer rotate the portraits whatever the prefix.

Red, then green: in `writer.test.ts` a foreign `aaa-foreign` that sorts first, with prefixes `'test-'` and `''`, and a write with no candidates, got 3 portraits (3 failed), then the written candidates kept indexes 0 and 1 and the foreign row got none (37/37). The integration tier still counts 327 portraits; `253-02-perm-closed-project` (all 139 projects) green.
