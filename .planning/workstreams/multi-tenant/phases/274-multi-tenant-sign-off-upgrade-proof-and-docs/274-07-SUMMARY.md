---
phase: 274-multi-tenant-sign-off-upgrade-proof-and-docs
plan: 07
subsystem: close
tags: [e2e, opt-in, plants, records]
requires: [274-06]
requirements: [CLOSE-01, CLOSE-02, CLOSE-03]
---

# Phase 274 Plan 07: opt-in runs, plants, SC4 re-check and records Summary

## Failure texts that count as a plant's own reach, fixed before the first plant run (plan check W8)

- Test (7), `lands in its own project`: `lands in its own project` as the assertion's text (a ticket in the wrong project), or `the page did not hydrate`, the text read from `tests/e2e-runs/273-05-p5-page-project-cache-red/results.json` for a page that cannot load its project's data.
- Test (6), `admits each admin to their own projects only`: `bare 404`, or a text naming the foreign project.
- A `Test timeout of` text, or any other, never counts.

## Opt-in runs (after `yarn db:reset`, 46 migrations)

Each: `wrapper-exit` 0, `exit` 0, no void marker, `preflight-failures` 0, 0 unexpected, 0 skipped, `VERDICT OK`, titles equal to 274-04's listing.

| Run dir (`tests/e2e-runs/`) | Head | Passed | Frontend / edge / instance |
|---|---|---|---|
| `274-07-two-project-isolation` | `214cf3601` | 8 | host / host / repo |
| `274-07-central-recovery` | `214cf3601` | 6 | host / host / repo |
| `274-07-central-bank-id` | `214cf3601` | 9 | host / single / repo |
| `274-07-downstream-fixture` | `214cf3601` | 11 | single / single / fixture |
| `274-07-edge-host-mode` | `214cf3601` | 6 | single / host / repo |
| `274-07-consent-free` | `214cf3601` | 7 | single / single / repo |
| `274-07-two-project-isolation-2` | `6a3c389a2` | 8 | host / host / repo |

After every run: `tenant_zone` NULL, `project_domains` 0, no `…273a01`/`…273b01` project, no `e2e-273-%` user. A first, broader helper query counted the wrapper's standing `invitation_link_witness`, `invitation_link_witness_open` and `test_identity_registrations`; no `test_project_%` helper was left after the two-project runs, checked with a narrowed query.

## Plants

First pass at `214cf3601`: P1, P3 and P4 as predicted. **P2 was not accepted.** Its leak was caught in (2)–(5), but (7) also failed, with `Test timeout of 180000ms exceeded`, a text ruled out in advance. Cause: the test looked the support entry up by the project's Finnish label, P2 served the page in English, and the unbounded click waited out the test. That is a defect of the test, which is about the project a ticket lands in; the locale is the subject of (3)–(5). Fixed in `6a3c389a2` (one line: the controls are found in the page's own language). Lint, format, `typecheck:tests` and unit (27/27) passed, then the clean run and all four plants were made again.

| Plant | Run (`tests/e2e-runs/`, judged) | 274 | 273 |
|---|---|---|---|
| P1 | `274-07-p1-root-load-cache-red-2` | (1) 48/48, (2) 4/4 crossed; others green | (1) 48/48, (2) 4/4 |
| P2 | `274-07-p2-locale-memo-red-2` | (2) 34/96, (3) 24/48, (4) 72/192 crossed; (5) red; others green | (2) 16/96, (3) 24/48, (4) 70/192; (5) red |
| P3 | `274-07-p3-shared-i18n-scope-red-2` | (2) 74/96 crossed; others green | (2) 77/96 |
| P4 | `274-07-p4-admission-cache-red-2` | (6) red at `bare 404`; others green | (6) red, 307 not a bare 404 |

Each: `wrapper-exit` 1, `exit` 1, 0 did not run, the plan's verdict command unchanged and OK, the patch reverted and the tree clean. The predictions for (6) and (7) held.

The fix does not touch the full run: `two-project-isolation` is opt-in and none of its tests is among `274-full`'s 1199.

## SC4 re-check (2026-12-22)

- `origin/akita-ship-wip` is still `1fe3f8ec2`; PR #960 open, draft, `clean`.
- `fc0e10348`, `f12ab7745`, `5be3ce6cf` are ancestors of the base and of HEAD.
- Over the base, only `A` lines for `00038`–`00046`.
- v2.20 moved from `08d7ec66d` to `649817cc5`, with no change under `apps/supabase`; the collision hand-over of 274-01 stands.
- Since `0a33c32e9`: nothing changed under `apps/supabase`, `packages`, `instance` or `apps/frontend/src`; `E2E-EXPECTED.json` unchanged; all eight 273 patches pass `git apply --check`.

## Docs

`da8fc7067`: the deployment guide's upgrade passage names the two differences of 274-05 (the prefixes of `da`, `et`, `fr`, `lb`; the root-relative `Location`). Docs build and `validate:links` green. This also corrects the passage's claim that only the default's prefix redirects.

## Commits after the gates head `bccd5690b` outside `.planning/`

`6a3c389a2` (one opt-in spec) and `da8fc7067` (one docs page). The affected gates were run on them; pgTAP, the Terraform tests, `db:lint:sql`, `yarn build` and the frontend typecheck were not run again, since nothing they read changed.

## Operator answers as applied

S1 no rebase; S2 local proof; S3 P1–P4; S4 allowlist, with A2a accepted and A2 corrected on 2026-12-21; S5 one full run on the upgraded database; S6 Known Gaps listed in STATE; S7 no box was ticked, so 271-1..3, 272-4 and 273-1 are left for the milestone close, and 273-2 is resolved by `35c89b3b5`; S8 debt in STATE. CLAUDE.md:52 (274-02's hand-back) was applied by the orchestrator in `5b3048867`.

## Pending operator review (reversible)

- 274-02: three prefixes joined `INVITATION_ADDRESS_PREFIXES`; `_scratch/` keeps only its README.
- 274-04: Terraform providers came from a mirror checked against the tracked lock files' hashes.
- 274-05: `compare.sh` gained the A2a rule after the observation, on the operator's answer.
- 274-07: test (7) finds its controls in the page's own language (`6a3c389a2`).

## Hand-overs

- To the milestone close: the Known Gaps list in STATE.
- To whichever of v2.20 and this branch lands second: the collision in `274-01-SUMMARY.md` § SC4 record.
