---
phase: 201-nomination-editor-integrity
verified: 2026-12-02T13:30:00Z
status: passed
score: 4/4 must-haves verified
overrides_applied: 0
deferred:
  - truth: "Screen-reader announcements (reads rows 4-7, 9, 10), the keyboard-alone walk (row 4), the pointer half of row 5, the role=status ruling (row 8), the voter election page with a long election name at 320 px (row 11), the `changed` wording after a forwarded refusal"
    addressed_in: "Phase 206"
    evidence: "ROADMAP Phase 206 § Carried from Phase 201 lists each of them; Phase 201's Operator line allows carrying to the Phase 206 walk any UI-contract read that cannot be made a browser assertion"
  - truth: "Nominations view's seventh state (no facts in page data) and the transient rebuild frame after `changed`, as stated limits"
    addressed_in: "Phase 206"
    evidence: "ROADMAP Phase 206 § Carried from Phase 201: 'the nominations view's seventh state ... unreachable ... and the transient rebuild frame after a changed refusal, whose loading face alone is scanned, both as stated limits'"
---

# Phase 201: Nomination Editor Integrity — Verification Report

**Phase Goal:** A candidate defining their own nomination can never destroy an administrator's concurrent change, and the database itself refuses an out-of-bounds or out-of-project nomination.
**Verified:** 2026-12-02 (worktree `/home/user/vaa-wt/merge`, branch `gsd/v2.18-wave-b-merge`, HEAD `bc2bc3db3`)
**Status:** passed
**Re-verification:** No (initial verification)

No E2E run and no database access were made by this verification. Evidence is the code and tests on the tree and the artifacts of `tests/e2e-runs/waveB-final-full`, read directly (not through SUMMARY claims).

## Goal Achievement

### Observable Truths (ROADMAP success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | When an administrator adds or changes a nomination while a candidate's editor is open, the candidate's save neither deletes nor overwrites it. The candidate is told and shown the current state, and an E2E test makes the concurrent change (NOM-09). | VERIFIED | DB: `00008_nomination_write_integrity.sql` compares the whole writable set against `p_expected_versions` (OV003). The DELETE and every UPDATE are conditional on the read `updated_at`, and a shortfall is classified OV003 vs 42501 by `private.nomination_change_raised`. Client: `supabaseDataWriter.ts:806` sends `p_expected_versions`, maps OV003 to `nominationsChanged` (l.186), and `details/+page.svelte:595` rebuilds with `appearedIdsOf`. Browser: `concurrent.spec.ts` has 3 tests (an add in an unchosen election, an add at another constituency of a chosen election, a symbol change). Each makes the admin write between page steps, then asserts the `data-outcome="changed"` non-empty message, the cards as stored (admin row `kept`, not moved), the admin's symbol, and that a second press writes nothing of the old draft (DB read-back). All 3 `passed` in `waveB-final-full/results.json`. |
| 2 | The nomination write path refuses oversized arguments and a parent or constituency outside the project's elections, each refusal covered by a pgTAP test seen failing first (NOM-10). | VERIFIED | `p_nominations` was bounded at 1000 already in 177.1 (`nomination_list_checked`, pgTAP 46/47). The new `p_expected_versions` bound (1000, counted before any key is read) is in `nomination_versions_checked`. The validation loop raises 22023 before any write for: an election of another project, a new or moved constituency not of its election or project, and an `entity` parent of another project. pgTAP `61-nomination-write-integrity.test.sql` (plan 14): W1-W3, VERSIONS 1001/1000, EARLY E1-E6. A planted AFTER DELETE trigger proves "before any write". `evidence/201-01-db.md` shows the red run on the old function (tests 1-4, 6, 8-12 `not ok`), a separate planted red for W3, then green (67 files, 3072 tests). The parent may be unconfirmed per operator ruling § 2, so no confirmation refusal was expected. |
| 3 | Every nomination-editor and nominations-view state that only component tests held is reached by a browser test or an axe scan (NOM-11). | VERIFIED | The states todo's component-only items 1-5 are reached by 7 `states:` tests, all passed. Item 6 (the seventh view state) is unreachable because a layout above shows an error view, so it is carried to Phase 206 as a stated limit, as the Operator line permits. Scan items 7-12: all 16 named scan entries exist in `scans.spec.ts`, and each ran in light and dark and passed. The 8 phone tests, 6 `locales:` (320 px in da/et/fi/fr/lb/sv) and 3 `keys:` tests passed. `perm-contestant-nominations`: 164 tests, 0 non-passed. |
| 4 | `nominationsEditable` is a required input of the task state; omitting it is a type error at every caller (NOM-12). | VERIFIED | On the tree the field is `nominationEntryOffered` (D-201-07: the todo's name would misname it, because it also requires an admissible election). `taskState.ts:73` declares it non-optional. All three non-test callers of `taskStateOf` pass it: `contestantContext.svelte.ts:243`, `profile/+page.svelte:224` and `questions/[questionId]/+page.svelte:154`. The `@ts-expect-error` guard at `taskState.test.ts:1607` was seen red ("Unused '@ts-expect-error' directive") with the field optional (`evidence/201-02-types.md`). The intent is met; only the name differs from the roadmap's wording. |

**Score:** 4/4 truths verified

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | UI-contract reads no browser can make (screen-reader wording, keyboard-alone and pointer walks, the `role=status` ruling, VoiceOver, Button-with-href, long election name on the voter page, the `changed` wording after a forwarded refusal) | Phase 206 | ROADMAP Phase 206 § Carried from Phase 201 |
| 2 | Seventh nominations-view state; transient rebuild frame after `changed` (stated limits) | Phase 206 | same section |

### Required Artifacts

| Artifact | Status | Details |
|----------|--------|---------|
| `apps/supabase/supabase/migrations/00008_nomination_write_integrity.sql` | VERIFIED | 458 lines. Applied in the final run (00001-00010). Mirrored in `schema/503-entity-rpcs.sql` (schema-equivalence EQUAL per 201-01 evidence). |
| `apps/supabase/supabase/tests/database/61-nomination-write-integrity.test.sql` | VERIFIED | 14 assertions, with planted-interleaving triggers |
| `apps/frontend/src/lib/contestant/tasks/taskState.ts` | VERIFIED | Required field, wired to 3 callers |
| `apps/frontend/src/lib/contestant/nominations/nominationDraft.ts` (`appearedIdsOf`) | VERIFIED | Used by `details/+page.svelte` |
| `supabaseDataWriter.ts` (version map, OV003 mapping) | VERIFIED | Sends `p_expected_versions` |
| `tests/tests/specs/perm/perm-contestant-nominations/{concurrent,states,scans,phone,locales,keyboard-focus}.spec.ts` | VERIFIED | All present. Every title passed in the final full run. |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| details step save | `set_entity_nominations` | `supabaseDataWriter` RPC with `p_expected_versions` | WIRED |
| OV003 | `changed` outcome / rebuild | writer code map → details page `appearedIdsOf` rebuild | WIRED (browser-proven by `concurrent:`) |
| contestant context / profile / question pages | `taskStateOf` | `nominationEntryOffered` from `nominationEntryOfferedOf` | WIRED |

### Behavioral Spot-Checks / E2E evidence

| Behavior | Check | Result | Status |
|----------|-------|--------|--------|
| Final full suite | `waveB-final-full/exit`, `wrapper-exit`, `VOID-*`, `results.json` stats | exit 0/0, no void marker; expected 872, unexpected 0, flaky 0, skipped 0 | PASS |
| Run is on current code | `git diff f76480489 HEAD -- . ':!.planning'` | empty (only `.planning/` changed since run head) | PASS |
| Phase project count | `perm-contestant-nominations` in results.json | 164 = 106 (196-full) + 58, 0 non-passed | PASS |

### Probe Execution

Not applicable: the phase declares no probe scripts.

### Requirements Coverage

| Requirement | Source Plan | Status | Evidence |
|-------------|-------------|--------|----------|
| NOM-09 | 201-01, 201-03 | SATISFIED | Truth 1 |
| NOM-10 | 201-01 | SATISFIED | Truth 2 (parent rule per operator ruling § 2) |
| NOM-11 | 201-04, 201-05, 201-06 | SATISFIED | Truth 3 (reads carried to 206 per Operator line) |
| NOM-12 | 201-02 | SATISFIED | Truth 4 (field name `nominationEntryOffered`, D-201-07) |

No orphaned requirements: REQUIREMENTS.md maps only NOM-09..12 to Phase 201.

### Anti-Patterns Found

None in the 41 apps/packages/tests files touched by `(201…)` commits. There are no TBD/FIXME/XXX/TODO/HACK markers, no `.only`, `.skip` or `.fixme`, and no planning references (`D-201`, `.planning/`, plan numbers, NOM ids) in code comments.

Informational, outside the phase: the pre-existing `format:check` finding on a docs page, and the dev-seed integration guard that needs `SUPABASE_URL` in a worktree with no `.env` (`deferred-items.md`).

### Notes (not gaps)

- **Red-first browser runs** of 201-03..06 are not shown. Operator ruling 2026-12-02 § 5 limits red-first runs to non-perm projects. Their unit and component tests and the pgTAP file were seen red, and the scan entries each have a red patch (`evidence/201-05-scans-red.patch`).
- **Items carried by number** to `.planning/todos/pending/2026-12-01-201-nomination-editor-items-left-open.md`: write-path items 4-14 and states items 14, 15, 17-23, 25-28. They are read-from-code behaviours, never-red assertions and harness risks, not editor states held by component tests alone. One borderline case: item 20 ("page stays mounted through the rerun after a save", observed for the entity layout in `afterSave.svelte.test.ts`) is a remount property rather than a rendered state, so it does not fail SC3.
- **Two saves creating the same parent nomination at once** (write-path item 4) is untested and unchanged, documented on `private.parent_nomination_resolved`.

### Human Verification Required

None for this phase. The person-only reads are already scheduled in Phase 206's walk (see Deferred Items).

### Gaps Summary

No gaps. Each of the four success criteria is backed by code on the tree, a test seen red (pgTAP, typecheck, unit), and a green browser or pgTAP result. The final full E2E run is on code identical to HEAD.

---

_Verified: 2026-12-02T13:30:00Z_
_Verifier: Claude (gsd-verifier)_
