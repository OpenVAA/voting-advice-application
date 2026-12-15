---
title: Whole-tree comment-hygiene pass on old planning references
priority: low
source: v2.17 review-stack sweep, decision F5 (SWEEP-DECISIONS.md, 2026-12-04)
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
