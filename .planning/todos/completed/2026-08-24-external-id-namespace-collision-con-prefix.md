---
created: "2026-08-24T19:33:00.000Z"
title: Hand-authored con_01..con_05 now share ConstituenciesGenerator's synthetic namespace
area: dev-seed
files:
  - packages/dev-seed/src/templates/default.ts
  - packages/dev-seed/src/generators/ConstituenciesGenerator.ts
resolves_phase: 254
tags: [dev-seed, bug]
keywords: [external-id, namespace, collision, constituencies, templates]
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "dev-seed"
  app: "none"
  type: "bug"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Latent (count 0); rename to semantic ids"
---

## Problem

Phase 145 plan 06 renamed the `default` template's hand-authored constituency identifiers
`c_01`–`c_05` to `con_01`–`con_05`, adopting the typecode read from
`ConstituenciesGenerator.ts:65`. That achieved the intended idiom consistency, but it put
hand-authored ids inside the generator's **synthetic** `con_NN` namespace, whose counter
restarts at `i=0` regardless of any `fixed[]` rows already present.

It also contradicts the convention `default.ts:36-38` states in its own header — semantic names
for hand-authored rows, zero-padded numeric for generated ones.

Latent today because the collection declares `count: 0`, so no synthetic constituency is ever
generated. The pre-rename `c_01` form could not collide; the post-rename form can. Anyone who
later sets a non-zero `count` on that collection gets an external-id collision, and because
`external_id` is the bulk upsert's key, the symptom would be silently overwritten rows rather
than an error.

## Solution

Pick one, and state which in the template header so the convention stops being ambiguous:

1. Give the hand-authored rows a distinguishable form within the same typecode
   (e.g. `con_fixed_01`, or a semantic slug like `con_uusimaa`), keeping the typecode consistent
   while leaving the synthetic counter's namespace free. Preferred — it satisfies TMPL-04's
   idiom goal without re-arming the collision.
2. Make `ConstituenciesGenerator` start its counter past any `fixed[]` rows. Fixes the class for
   every collection, but is a wider change with its own ordering assumptions.

Whichever is chosen, `ALLIANCE_MEMBERSHIP` and any other by-value consumer must move with it —
plan 06 established that it is the only such map in `packages/dev-seed`, and phase 145's strand
proof (`S1`…`S4`) is the template for showing a rename does not strand rows.

## Source

Phase 145 code review, finding WR-04.

## Deferred by phase 252 (2026-12-14)

Not taken. The rename is in `packages/dev-seed/src/templates/default.ts`, which v2.20 (`origin/feat/voter-production-readiness`, `424d5744f`, `890145549`) changes. Take it up after the v2.20 restack.

## Resolution (phase 254, 2026-12-14)

Option 1 (semantic slugs), done in plan 254-06.

- `default.ts`'s five rows are now `con_uudenmaa_north`, `con_uudenmaa_south`, `con_varsinais_suomi`, `con_satakunta_east` and `con_pirkanmaa`, in the same order (the order `nominations-override.ts` reads them in). The header's idiom paragraph now says why a hand-authored row never takes the zero-padded form: the generator's counter starts at 0 whatever `fixed[]` rows the collection holds. The comments in `defaults/alliances-override.ts` and `defaults/nominations-override.ts` name the new ids. `ALLIANCE_MEMBERSHIP` keys on organizations, not constituencies, so it did not move. `git grep -n "con_0[1-5]" -- ':!.planning'` returns 0.
- Guard: `tests/templates/fixedIdNamespace.test.ts` over `BUILT_IN_TEMPLATES`. Red first (`5ccac1937`, `default: con_01` … `con_05`), green after the rename (`2c64ca5c5`). `default.test.ts` Test 31 pinned the `seed_con_\d{2}` form and now pins the semantic form.
- Strand proof: the default template's pipeline output (1 election, 1 group, 5 constituencies, 8 organizations, 2 alliances, 5 categories, 29 questions, 327 candidates, 377 nominations, 1 settings row) before the rename, with the five ids mapped by text substitution, is byte-identical to the output after it (SHA-256 `3e2c7d1a…8655`). The derived alliance- and organization-nomination ids move with them, and no row is stranded.
- Other collections, checked by hand against every generator's typecode (`alliance_`, `cand_`, `cg_`, `election_`, `faction_`, `nom_cand_`, `org_`, `cat_`, `q_`): no built-in template authors an id in another generator's namespace.

Closed at the phase's end (2026-12-15): the full run `tests/e2e-runs/254-final` (head `885457405`) is green, 1034/1034 in 139 projects, with the same test identities as `253-final`.
