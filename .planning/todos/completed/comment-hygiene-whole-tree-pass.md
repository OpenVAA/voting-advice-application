---
title: Whole-tree comment-hygiene pass on old planning references
priority: low
source: v2.17 review-stack sweep, decision F5 (SWEEP-DECISIONS.md, 2026-12-04)
resolves_phase: 255
tags: [hygiene, comments, frontend, tests]
keywords: [comment-hygiene, planning-references, historical-narrative]
triage:
  date: 2026-12-13
  package: "frontend"
  app: "-"
  type: "tech-debt"
  size: S
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "About 30 comment blocks in 8 frontend files"
---

About 30 comment blocks in 8 frontend files carry planning references beyond the bare `see phase N` form and
historical narrative. The v2.17 branch did not change them (or changed them only by the subpath-import rewrite), so the
review-stack sweep left them out of its pass. The files listed by the slice 06 disposition
(`.planning/workstreams/deployment/review-stack/disposition-C-frontend-lib.md`, the "Pre-existing comments" row):

- `apps/frontend/src/lib/_guards/eslint-adapter-boundary-guard.test.ts`
- `apps/frontend/src/lib/api/README.md` (§ the four modules)
- `apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.concurrency.test.ts` (heaviest)
- `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts`
- `apps/frontend/src/lib/api/adapters/supabase/utils/parseOutcome.type.ts` (`ParseSource` docblock)
- `apps/frontend/src/lib/components/input/Input.svelte.test.ts`
- `apps/frontend/src/lib/server/admin/features/adminJobLifetime.test.ts` (heaviest)
- `apps/frontend/src/routes/routeConsistency.test.ts`

Before starting, run the hygiene grep across the whole tree (`hygiene-grep-report.sh` from `Skill("ship-review-stack")`),
because more files may qualify by then. Rewrite the comments by CLAUDE.md § Comment Hygiene.

## Progress (phase 255, plan 03, 2026-12-15)

Four of the eight files were read in full for historical narrative and planning references (255 CONTEXT D-30); commit `634b0053d`, comments only (`comments-only.mjs` equal):

- `apps/frontend/src/lib/api/adapters/supabase/supabaseAdapter.concurrency.test.ts`: 9 comment blocks (14 lines) rewritten (header, seam, fake client, driver, probes, vector). Example: the seam docblock's "`157.2-02` FLIPPED THIS ONE FUNCTION'S BODY ... until `157.2-03` through `157.2-06` converted them" now states the RED/GREEN difference the seam's body makes, with no plan history.
- `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts`: 15 comments rewritten. Example: "The provider used to map that to `{}`, the voter app then rejected ..." now reads "Mapped to `{}`, the empty election data would be rejected ...".
- `apps/frontend/src/lib/api/adapters/supabase/utils/parseOutcome.type.ts`: 1 block (the `ParseOutcome` docblock's `CLAUDE.md §` pointer, written without the section sign). The `ParseSource` docblock carries no planning reference or narrative and is unchanged.
- `apps/frontend/src/lib/_guards/eslint-adapter-boundary-guard.test.ts`: 1 block (the warm-up comment's "from a measured gate failure recorded in ..." / "the fix is to ..." restated as the present constraint).
- `apps/frontend/src/lib/api/README.md`: read and left unchanged. It is Markdown, which the phase-255 sweep does not edit (CONTEXT D-02).

Left for plan 255-04 to read in full: `apps/frontend/src/lib/components/input/Input.svelte.test.ts`, `apps/frontend/src/lib/server/admin/features/adminJobLifetime.test.ts`, `apps/frontend/src/routes/routeConsistency.test.ts`.

## Progress (phase 255, plan 04, 2026-12-15)

The remaining three files were read in full for historical narrative and planning references (255 CONTEXT D-30); commit `e238ee482`, comments only (`comments-only.mjs` equal), each rewritten block keeping its line count:

- `apps/frontend/src/lib/components/input/Input.svelte.test.ts`: 2 blocks (6 lines): the file header and the `mountSubject` docblock. Example: "Phase 159, criterion 2 (D-H2). The multi-text input is being absorbed into `Input` as an extracted part, and multilingual support lands in the same change" now reads "The multi-text input is a part of `Input`, and it has a multilingual kind"; the cases' "RED on unmodified source" and "Until that kind exists" are restated as what cases 6-7 assert.
- `apps/frontend/src/lib/server/admin/features/adminJobLifetime.test.ts`: 7 blocks (12 lines): the header (ids, the `157.2-01`/`157.2-06` history and its ledger file, "Research measured", "facts 11 and 12", "the plan's acceptance criterion is a grep"), the `startJob` docblock, the apparatus probe, the overlap control, the job-credential docblock and two inline comments. Example: "A job used to borrow the initiating HTTP request's client ... These cases assert that it no longer does" now reads "A job must not borrow ... These cases assert that it does not".
- `apps/frontend/src/lib/routes/routeConsistency.test.ts`: 2 blocks (6 lines): the header and the handler-identifier docblock. Example: "which is the shape the Admin App itself had before the table existed — protected in name, ungated by the hook" now ends at "no gate row — protected in name, ungated by the hook"; "no longer named for one of them" became "named for neither".

All eight files are now done: six read in full and rewritten across plans 255-03 and 255-04, the adapter boundary guard's narrative rewritten in 255-03, and `apps/frontend/src/lib/api/README.md` read and left unchanged because it is Markdown (CONTEXT D-02). The todo is ready to move to `completed/` in plan 255-10.

## Resolution (phase 255, 2026-12-15)

Resolved by phase 255 (workstream `test-speed-debt`). All eight files were handled, as the progress notes above record:
- Six were read in full and rewritten: plan 255-03, commit `634b0053d` (`supabaseAdapter.concurrency.test.ts`, `supabaseDataProvider.test.ts`, `parseOutcome.type.ts`), and plan 255-04, commit `e238ee482` (`Input.svelte.test.ts`, `adminJobLifetime.test.ts`, `routeConsistency.test.ts`).
- The adapter boundary guard's narrative was rewritten in 255-03.
- `apps/frontend/src/lib/api/README.md` was read and left unchanged, because it is Markdown, which the sweep does not edit (255 CONTEXT D-02).

The whole-tree hygiene grep the note asks for was run as the phase's census over `apps/`, `packages/`, `tests/` and `infra/`. Every comment occurrence it found (361 gate-row and 251 escape-row hits in 107 files) was swept in plans 03-08. The census and rule 3 are at 0 at the tip.

The proof is comments-only over the whole range (122 files equal), and the six ledgers replay byte-identically. The counted full run is `tests/e2e-runs/255-final`: 1034/1034 in 139 projects, titles equal to `254-final`'s. A reference found later in a comment outside the swept blocks goes to `.planning/todos/pending/2026-12-15-planning-references-found-after-close.md`.
