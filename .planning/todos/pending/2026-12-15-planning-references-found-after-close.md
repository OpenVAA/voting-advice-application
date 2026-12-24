---
created: 2026-12-15
title: "Planning references and narrative found in comments after phase 255 closed"
area: comment hygiene (apps, packages, tests, infra)
severity: minor
source: "phase 255 CONTEXT D-35, filed by plan 255-10"
files:
  - packages/dev-seed/src/template/collectionNames.ts
  - tests/tests/specs/voter/cold-entry-dataroot.spec.ts
  - packages/dev-seed/tests/template/permittedKeys.test.ts
  - apps/frontend/src/lib/layouts/main/MainContent.svelte
resolves_phase: null
tags: [hygiene, comments]
keywords: [comment-hygiene, planning-references, historical-narrative, found-after-close, ledger]
triage:
  date: 2026-12-15
  package: "-"
  app: "-"
  type: "tech-debt"
  size: XS
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Carrier for finds after the close; add each find below"
audit_acknowledged:
  milestone: v2.23
  at: 2026-12-23
---

# Planning references found after phase 255

## Why this exists

Phase 255 met SC1 by its completeness standard (CONTEXT D-35). Every canonical row of `255-CONTEXT.md` D-23 is at zero in comments under the four trees, and each sweep plan read every flagged block in context and also rewrote what reading found there. Regular expressions are not exhaustive. A reference that no row flags, in a block no batch read, may remain. This todo collects such finds.

The canonical table, which is the one definition of every row, is `255-CONTEXT.md` D-23 (`.planning/milestones/v2.22.1-phases/255-planning-reference-sweep/`). The census (`tools/census.mjs`) and rule 3 (`scripts/report-planning-refs.mjs`) implement it.

## Seen during the sweep, outside every block read

- `packages/dev-seed/src/template/collectionNames.ts:17`: `MOVED here from ...`, historical narrative (plan 255-07).
- `tests/tests/specs/voter/cold-entry-dataroot.spec.ts:6`: `they FAIL against the pre-fix (aliased) source`, historical narrative (plan 255-08).
- `packages/dev-seed/tests/template/permittedKeys.test.ts:246`: cites `162-07b` and says it "used to be a `RELATIONSHIP_REFS` entry" (phase 255 verification).
- `apps/frontend/src/lib/layouts/main/MainContent.svelte:90`: an HTML comment ending `— NAVA11Y-02 app-wide.` (phase 255 verification).

## Shapes the canonical rows miss, which reading caught

Search for these when looking for more:
- a phase-plan id followed by a colon or a letter suffix: `162-14:`, `162-07b` (G10's lookahead excludes `:`, and `\b` fails before a letter)
- task ids with a digit inside the letters: `NAVA11Y-02` (G8 wants `[A-Z]{2,}` directly before the dash)
- one-letter-prefix ids: `S-5`, `L-2`, `C-2`, `P-3(a)`, `V-6(A)`, `Pitfall-1` (left to reading by D-35)
- `fact N`, `wave N`, `section N.N`, `ledger row N`, `task 2 Q2`
- `per —` and `(.3):` remnants of a stripped reference
- planning-ledger row ids such as `F2-BOGUS-RED`, `DEF-133-01`, `W2`

## How to sweep a find

Follow the same method and records as phase 255:
1. Rewrite by CONTEXT D-03: keep the meaning and lose the reference; history becomes present tense; a planning path becomes the open issue it pointed at; a README pointer stays, without `§`.
2. Prove comments only: `node <phase>/tools/comments-only.mjs --base <commit before> --nonempty -- <files>`. Keep cited line counts: `census.mjs --citations --check <commit before>`.
3. Commit as `style(...)`, then extract a ledger entry for the parallel branches with `node <phase>/tools/ledger.mjs extract --base <commit before> --head <commit> --plan <id> --out <ledger file>`.
4. `yarn report:planning-refs` stays at 0 findings.
