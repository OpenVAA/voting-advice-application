# Phase 246: Question Editor - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-14
**Phase:** 246-question-editor
**Areas discussed:** Order key type, Reorder write path, Project-wide question order, Exhaustion, Utility location

Operator directive given with the command: "use fractional ordering for any ordering updates so that we need not write all rows to move one. Implement this as a utility in the admin writer package (if that looks like the best location)." The editor UI was already settled by the approved 246-UI-SPEC.md, so the discussion covered ordering only.

---

## Order key type

| Option | Description | Selected |
|--------|-------------|----------|
| Numeric midpoint | `double precision` `sort_order`, midpoint of neighbours; @openvaa/data numeric `order` unchanged | ✓ |
| String keys (lexorank) | Lexicographic text keys, no precision limit; changes the column type, data `order`, comparator and codec | |
| Sparse integers | Integers spaced by 1024, renumber nearby rows on collision | |

**User's choice:** Numeric midpoint. This came after the operator asked "How many moves does the first option cover?"
**Notes:** Answer given: unlimited for top and bottom moves and for moves into different gaps. About 45–52 inserts into the *same* gap before the precision of a double runs out, at which point that one sibling list is re-keyed.

## Reorder write path

| Option | Description | Selected |
|--------|-------------|----------|
| Keep whole-arrangement post, diff to minimal | Page unchanged; utility computes the fewest moved rows (LIS); a replacement RPC writes only those atomically, keeping OV013 | ✓ |
| Per-move writes | Each move saved immediately as one row update; changes 245's Save order UX | |

**User's choice:** Keep the whole-arrangement post and diff it to the minimal set of moves.

## Project-wide question order

| Option | Description | Selected |
|--------|-------------|----------|
| Drop it | Question keys are per category; readers sort category then question; moving a category writes one row | ✓ |
| Keep it | Moving a category re-keys its questions | |

**User's choice:** Drop it.

## Exhaustion

| Option | Description | Selected |
|--------|-------------|----------|
| Re-key the sibling list | Evenly re-space only that category's questions or the category list, in the same write | ✓ |
| Re-key everything | Renumber the whole project | |

**User's choice:** Re-key the sibling list.

## Utility location

| Option | Description | Selected |
|--------|-------------|----------|
| @openvaa/app-shared utils | `packages/app-shared/src/utils/`, beside `bySortOrderThenId`; reusable by the writer, import and dev-seed | ✓ |
| @openvaa/core | Lowest in the dependency graph; holds no row conventions | |
| Frontend `api/` beside adminWriter.ts | Adapter-agnostic, but frontend-only | |

**User's choice:** @openvaa/app-shared utils.
**Notes:** The operator interjected mid-discussion: "It should be in the generic adminwriter not supabase", then "Or just a generic util". The scout found no adapter-agnostic AdminWriter base, only the factory `apps/frontend/src/lib/api/adminWriter.ts`, so a generic util was offered and chosen.

## Claude's Discretion

- Module and function names, the epsilon and the re-key spacing.
- How the replacement RPC proves the set is not stale (OV013).
- Whether the migration normalises existing project-wide question keys to per-category keys.

## Deferred Ideas

- Fractional keys for the other ordered tables (elections, constituencies, entities, nominations).
- Phase 247's import and dev-seed reusing the utility.
