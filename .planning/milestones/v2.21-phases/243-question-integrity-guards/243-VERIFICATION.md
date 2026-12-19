---
phase: 243-question-integrity-guards
verified: 2026-12-13T11:30:00Z
status: passed
score: 14/14 must-haves verified (4/4 roadmap success criteria verified; the 2 uncertain plan truths closed by re-run evidence)
overrides_applied: 0
re_verification:
  date: 2026-12-13T11:07:00Z
  by: orchestrator, both human_verification items run in one stack-lock hold from wt-243 at c6cd115ea's parent 65bbedaff
  evidence:
    - evidence/243-01-green-00028-79.txt (00-helpers + 79: All tests successful, Result PASS, 79 at 36/36)
    - evidence/243-01-green-00028-full.txt (full pgTAP: Files=87, Tests=3956, Result PASS)
    - evidence/243-01-control-drop-version-trigger.txt (DROP TRIGGER enforce_row_version ON public.questions: 79 fails exactly 29, 31, 33-36, Failed 6/36)
    - evidence/243-applied-versions.txt lines 243-verify-green, 243-verify-full, 243-verify-restore (has:00028, applied 00001..00028, verdict=ok; stack reset after the control)
deferred:
  - truth: "An admin sees each question's answer count in the Admin UI"
    addressed_in: "Phase 245"
    evidence: "Phase 245 SC1: '... sees the project's questions grouped by category ... and sees each question's answer count.'"
  - truth: "The editor sends the read version and turns OV007 into a reload offer (A2, PostgREST passing the trigger SQLSTATE on a table .update(), still open)"
    addressed_in: "Phase 246 (A2 check scheduled in Phase 245)"
    evidence: "Phase 246 SC4: 'a save that conflicts with another admin's newer edit offers to reload the current version'"
human_verification:
  - test: "In one `flock -o /tmp/claude-0/openvaa-stack.lock` hold from a checkout at HEAD 65bbedaff (or any later tip that still has 00028 as the phase's migration): `yarn db:reset`, the applied-version gate (`has 00028`), then 00-helpers + 79, then the full pgTAP suite. Keep the TAP output as `evidence/243-01-green-00028.txt`."
    expected: "79: `plan (36)`, 36/36 ok, no `Bad plan`. Full suite `Result: PASS` (about Files=87, Tests=3956, plus whatever 244 has added since)."
    why_human: "The green pgTAP runs and the six negative-control runs are recorded only as SUMMARY narration. Their gate lines exist in 243-applied-versions.txt, but no TAP output was kept. The verifier was told not to touch the shared stack, so it could not re-run them."
  - test: "Optional: in the same hold, repeat one negative control, for example `DROP TRIGGER enforce_row_version ON public.questions` followed by 79, then reset."
    expected: "79 fails cells 29, 31 and 33 to 36, as the SUMMARY's control table states."
    why_human: "Same reason. No negative-control output was kept as an evidence file."
---

# Phase 243: Question Integrity Guards Verification Report

**Phase Goal:** The database refuses the question edits that would corrupt references or stored answers, and an admin can see how many answers an edit touches and is protected from overwriting another admin's work.
**Verified:** 2026-12-13T11:30Z, at `origin/feat/admin-content-editing` = `65bbedaff` (clean tree).
**Status:** human_needed
**Re-verification:** No. This is the first verification.

**Constraint honoured:** nothing was run against the local Supabase stack: no reset, no pgTAP, no E2E. Database behaviour was checked in two ways. (1) Every pgTAP 79 cell was traced by hand against the committed SQL. (2) The recorded evidence was read: the red TAP output, the gate log, the A1 transcript, and the E2E run directories, read by absolute path. The read-only checks were git, file reads, and a `node` comparison of the run JSON files.

## Goal Achievement

### Observable Truths

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | SC1: a question naming another project's category is refused, by UUID and by external id, and pgTAP pins it | VERIFIED | `validate_question_category_project()` (103 / 00028) is `BEFORE INSERT OR UPDATE OF category_id, project_id` on `questions`. It raises 23514 unless `c.id = NEW.category_id AND c.project_id = NEW.project_id`. It is SECURITY DEFINER, EXECUTE is revoked, and `search_path=''`. 79 cells 11–17 cover admin_a and the service role (INSERT, category move, project move), each with a paired accepted case. Cell 18 covers the external id that only project B holds (`External reference not found …`, via `resolve_external_ref`, project-scoped) and bulk_import's bare UUID (23514). Cell 19 checks that a shared external id resolves to the item's own project. All of them are red at 00027 in `243-01-red-00027.txt`. |
| 2 | SC2: tightening multiple-choice bounds past stored answers is refused, as for ranking; pgTAP shows the refusal and the allowed loosening | VERIFIED | `validate_question_type_change` (105 / 00028): the early return now also covers `multipleChoiceCategorical` bounds. The new arm refuses `NOT fits(NEW) AND (old type ≠ MCC OR fits(OLD))`, skips empty and non-array values, and every refusal is re-raised with `ERRCODE = 'OV012'`. I traced cells 2–10 against the fixtures. Cells 2 and 4 refuse (3 selected over max 2, the candidate; 2 selected under min 3, the organisation). Cell 6 lets the loosening to max 4 through, then refuses. Cell 7 accepts QL (both answers were already out of bounds). Cell 8 skips the empty-array answer on QE. Cells 9–10 refuse choice removal and the ranking tightening with OV012. All are red at 00027. |
| 3 | SC3: for any question, an admin's session reads how many candidates and how many parties answered it | VERIFIED | `admin_question_answer_counts(uuid)` (505 / 00028) is INVOKER, STABLE, `search_path=''`, gated by `(SELECT COALESCE(public.user_can('project', p_project_id, 'project.edit_questions'), false))`. EXECUTE is granted to authenticated only. It LEFT JOINs every project question to `jsonb_object_keys(answers)` of candidates and organizations. 79 cells 23–28: admin_a and the inline project editor get `{QM:[2,1], QL:[1,1], QR:[1,0], QS:[2,1], QD(draft):[0,0]}`; candidate_a and admin_b get `{}`; anon has no EXECUTE. The types are in `database.ts:1500`, and RPC-NULLABILITY.md has § 5. A4 (empty-array entries count) is an open operator decision and not a gap. |
| 4 | SC4: a save carrying a stale version of a question or category is refused as a conflict, and the phase closes on a green full E2E run | VERIFIED | `enforce_row_version()` is `BEFORE UPDATE OF updated_at` on both tables. It raises OV007 when the version is stale and 22023 when it is NULL. The trigger name sorts before `set_updated_at` (`e` < `s`, both BEFORE UPDATE), so the guard reads the caller's value before it is overwritten. 79 cells 29–36 are red at 00027. In the A1 transcript (`243-01-concurrency.md`), the second session is refused OV007 after the first commits, and the stored row holds only session 1's write. OV007 already maps to `changed` (`supabaseAdminWriter.ts:102`). No existing writer names `updated_at` on these tables: grep found none in schema, functions, dev-seed or frontend, and bulk_import excludes it. So the opt-in guard regresses nothing. I checked the full run myself (see Spot-checks). |
| 5 | Category move: a category holding questions cannot change project | VERIFIED | Category arm of the same trigger, `BEFORE UPDATE OF project_id`. Cells 20–21. Note: cell 20 was also refused at 00027, by a unique-index collision (23505); it still discriminates on SQLSTATE. Cell 21 (QC_A2) is the clean pin. |
| 6 | `multiple_choice_selection_fits` agrees with `getEffectiveSelectionBounds` with the MCC defaults | VERIFIED | I computed all 12 cell-1 cases by hand from the SQL, and they match the expected array. The rule matches `Math.min(min ?? 1, n)` / `Math.min(max ?? n, n)`. Info: for `minSelections: 0` the data model's `assertValidSelectionBounds` throws (lowest 1), while the SQL clamps to 1. The DB accepts MCC min 0 (103, `p_lowest` 0). That mismatch predates this phase, and the helper's choice is the safe one. |
| 7 | A1 measured | VERIFIED | `evidence/243-01-concurrency.md`, with gate line `a1 last:00028 verdict=ok`. |
| 8 | 79 red at 00027 (`Failed N/N`, no Bad plan) and green at 00028; the full pgTAP suite passes | UNCERTAIN | The red half is verified: `Failed 36/36 subtests`, plan 36, 36 `GUARD:` cells, and each cell fails for the reason the SUMMARY names. The green half has **no persisted output**. Only the SUMMARY's narration (`Files=3, Tests=117`; `Files=87, Tests=3956`, PASS) and the gate lines `green-apply`, `task2-verify` and `full-pgtap` (verdict ok) support it. My cell-by-cell trace finds that all 36 should pass. |
| 9 | Each guard was seen failing under its negative control, and schema-equivalence was seen DIFFERENT | UNCERTAIN | The six control holds have gate lines (`control-tenancy`, `control-mcc-arm`, `control-strict`, `control-rename`, `control-drop-version`, `control-counts-gate`, all verdict ok), but their TAP output was not kept. The schema-equivalence control has no record beyond the SUMMARY. Every guard was seen failing in the persisted red run at 00027. The category-side trigger never had its own control; only its red cell covers it. |
| 10 | Every run was gated (reset, then applied versions equal to the files) | VERIFIED | `243-applied-versions.txt`: 17 lines, all `verdict=ok`. Red/preflight show `last:00027`; green, controls and A1 show `last:00028`; the E2E runs show `has:00028`. I read `applied-gate.sh`, and it does what it claims. |
| 11 | No phase commit changed an E2E spec, the Playwright config or a dev-seed template | VERIFIED | `git diff --stat 32d4a3a23 ee1234fa1 -- tests/` is empty. The two code commits `f51a321c1` and `7d66f39eb` touch only the pgTAP file, schema, migration, manifest, types, nullability doc and nullability script, plus planning files. |
| 12 | The database skill describes the guards as committed (OV012, widened OV007 with the exact-string rule, A2 open, the triggers, the RPC, A4) | VERIFIED | `SKILL.md` lines 103, 621–637 and 1758–1760. `schema-reference.md` has 10 mentions, including the RPC row with A4. `rls-policy-map.md:401` has the RPC gate. |
| 13 | 00028 / 79 / OV012 are free on v2.20 and v2.18 and distinct from 244's numbers | VERIFIED | I re-checked the freshly fetched refs myself. v2.20 `91aabba8c`: last migration 00026, highest pgTAP 77, OV001–OV010. v2.18 `c70cfd001`: last 00027, highest 75, OV001–OV010. No 00029 is on this branch yet. |
| 14 | The deferred multiple-choice write-time check is recorded as a todo | VERIFIED | `.planning/todos/pending/2026-12-13-multiple-choice-answer-bounds-at-write.md` mentions `multipleChoiceCategorical` 3 times. It is an open operator decision, not a gap. |

**Score:** 12/14 truths verified, 2 uncertain (evidence persistence, not observed defects). All 4 roadmap success criteria are verified.

### Deferred Items

| # | Item | Addressed In | Evidence |
|---|------|-------------|----------|
| 1 | The answer count shown in the Admin UI | Phase 245 | SC1: "… sees each question's answer count" |
| 2 | The editor sends the version and offers a reload on OV007; A2 checked | Phase 246 (A2 in 245) | SC4: "a save that conflicts with another admin's newer edit offers to reload the current version" |

The phase goal's "admin can see / is protected" is met at the database layer, which is what SC3 and SC4 contract for. The UI surfaces belong to these later phases.

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/supabase/supabase/migrations/00028_question_integrity_guards.sql` | helper, tenancy trigger, version trigger, MCC arm, count RPC | VERIFIED | 258 lines with a `WHAT IT ADDS` banner. The manifest sha256 `3bff7d16…` matches the file. It is the last migration. |
| `schema/011-validation-functions.sql` | `multiple_choice_selection_fits` | VERIFIED | The body is identical to the migration's (comment-stripped diff). |
| `schema/103-questions.sql` | two trigger functions, four triggers | VERIFIED | The bodies are identical to the migration's. Triggers at lines 113/118 (categories) and 302/308 (questions). |
| `schema/105-answers.sql` | MCC arm and OV012 | VERIFIED | Identical to the migration's. |
| `schema/505-question-rpcs.sql` | `admin_question_answer_counts` | VERIFIED | Identical to the migration's, with the `SELECT COALESCE(public.user_can` gate. |
| `tests/database/79-question-integrity-guards.test.sql` | the contract, `GUARD: ` prefix | VERIFIED | 1187 lines, `plan (36)`, 36 cells, BEGIN/ROLLBACK. |
| `packages/supabase-types/src/database.ts`, `RPC-NULLABILITY.md` | types, § 5 | VERIFIED | Both functions are present. § 5 reads "3 columns, 0 overridden". |
| `scripts/assert-rpc-return-nullability.mjs` | (not in plan) fused `RETURNS TABLE` form | VERIFIED | Deviation 2. It fixes a gate that would otherwise have missed the RPC. |
| skill files, todo, `243-02-number-recheck.md`, `243-02-full-run.md` | | VERIFIED | Present and substantive. |

### Key Link Verification

| From | To | Via | Status | Details |
|------|----|----|--------|---------|
| `103` `enforce_row_version` trigger | `set_updated_at` / `update_updated_at()` | name order of BEFORE triggers | WIRED | Both are BEFORE UPDATE FOR EACH ROW, and `enforce_row_version` < `set_updated_at`. The rename control (narrated) shows that a later-sorting name breaks current-version saves. |
| `105` `validate_question_type_change` | `011` `multiple_choice_selection_fits` | called for NEW, OLD and the max-nulled variant | WIRED | It is used in both loops. |
| `505` count RPC | `public.user_can` | scalar subquery gate | WIRED | `user_can` reads `public.grants` (301:602), so the inline editor with `[]` claims passes. |
| OV007 | `supabaseAdminWriter.ts` | `changed: 'OV007'` | WIRED (mapping) | It exists at line 102. A2 (does PostgREST surface the trigger's code on `.update()`) is open for 245. |

### Data-Flow Trace (Level 4)

| Artifact | Data Variable | Source | Produces Real Data | Status |
|----------|---------------|--------|--------------------|--------|
| `admin_question_answer_counts` | candidate_count / organization_count | `public.candidates` / `public.organizations` `answers` keys of the project | Yes. 79 cells 23–24 pin exact non-trivial counts. | FLOWING (no UI consumer yet; that is Phase 245) |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| 243-full is complete and green | read `/home/user/wt-243/tests/e2e-runs/243-full/{wrapper-exit,exit,head,summary.json}` | wrapper-exit 0, exit 0, head `ee1234fa1a34…`, counts total 1028 / passed 1028 / failed 0 / flaky 0 / skipped 0 / didNotRun 0. No `VOID-host-suspend.txt`. Preflight: 0 failures, 1 success. Restore ok. stdout: `1028 passed (48.4m)` | PASS |
| 243-full equals 242-full per project | node comparison of `byProject`, ignoring `durationMs` | 138 vs 138 projects, 0 differ | PASS |
| 243-full equals 242-full per title | node walk of both `results.json` | 1028 vs 1028 titles, 0 added, 0 removed. Every result status is `passed` (no retries, so no hidden flakes) | PASS |
| The tested head contains the guards, and nothing since changes code | `git merge-base --is-ancestor 7d66f39eb ee1234fa1`; `git diff --stat ee1234fa1 HEAD -- apps packages tests scripts` | ancestor ok; diff empty | PASS |
| Targeted runs of 243-01 | read three run dirs | voter-journey 5/5, contestant-journey 7/7, perm-candidate-editing 826/826, all wrapper exit 0 | PASS |
| Migration bodies equal the schema files | comment-stripped diff of 5 function bodies | all identical (the sanctioned equivalence gate needs the stack and was not run) | PASS |

### Probe Execution

None declared by the plans, and the phase is not a migration-tooling phase with `scripts/*/tests/probe-*.sh`. SKIPPED.

### Requirements Coverage

| Requirement | Source Plan | Description | Status | Evidence |
|-------------|-------------|-------------|--------|----------|
| MODEL-05 | 243-01, 243-02 | A question cannot name another project's category; MC bounds tightening is refused over stored answers | SATISFIED | Truths 1, 2, 5, 6 |
| MODEL-06 | 243-01, 243-02 | An admin sees answer counts per question; a stale save is refused as a conflict | SATISFIED (database layer; UI in 245/246) | Truths 3, 4, 7 |

No orphaned requirements: REQUIREMENTS.md maps only MODEL-05 and MODEL-06 to Phase 243. Their checkboxes still read Pending, and the orchestrator updates them.

### Anti-Patterns Found

| File | Line | Pattern | Severity | Impact |
|------|------|---------|----------|--------|
| phase-touched files | — | TBD / FIXME / XXX | none found | — |
| `schema/105-answers.sql` | MCC arm | The type-change-into-MCC branch (deviation 1) has no 79 cell | Info | It matters only for array-valued answers of an old ranking type. The empty-array guard is pinned on the bounds path. |
| `79-…test.sql` | cell 20 | Refused at 00027 by a unique-index collision (23505) | Info | It still discriminates by SQLSTATE. Cell 21 is the clean pin. |
| evidence/ | — | No green or control TAP output persisted | Warning | Truths 8–9 are uncertain; see Human Verification. |

### Human Verification Required

1. **Persist a green pgTAP run.** In one stack-lock hold: reset, then gate `has 00028`, then 00-helpers + 79, then the full suite. Keep the output as `evidence/243-01-green-00028.txt`. Expected: 79 at 36/36 and the full suite passing. Why: only narration supports the green runs, and the verifier was barred from the shared stack.
2. **(Optional) Re-run one negative control** in the same hold, for example drop `enforce_row_version` on questions. Expected: the cells the SUMMARY lists go red.

### Gaps Summary

No gap blocks the goal. The four roadmap success criteria hold in the committed SQL:
- Category tenancy is refused by UUID for every writer, and stays project-scoped by external id.
- Multiple-choice bound tightening is refused with OV012 only when it newly breaks an answer.
- The count RPC is gated by `project.edit_questions`.
- The `updated_at` version guard refuses stale saves with OV007, including under real concurrency.

I confirmed the closing full run myself: 1028/1028 at `ee1234fa1`, identical to `242-full` per project and per title, not void.

The status is human_needed for one reason: the green and negative-control pgTAP runs were never saved as evidence files, and this verification could not re-run them. A single lock-held pgTAP run that keeps its output would turn this into passed.

Open operator decisions, recorded and not counted as gaps:
- The multiple-choice write-time bounds check (todo).
- A4: the count includes empty-array entries.

---

_Verified: 2026-12-13T11:30Z_
_Verifier: Claude (gsd-verifier)_


## Re-verification (2026-12-13)

Both human-verification items were run by the orchestrator in one `flock` hold from `/home/user/wt-243` (gate `has 00028` before each run). 79 passes 36/36; the full pgTAP suite passes (Files=87, Tests=3956); with `enforce_row_version` dropped on `public.questions`, 79 fails exactly cells 29, 31 and 33–36, as the SUMMARY's control table states; the stack was reset afterwards and the gate re-recorded. Evidence committed in `c6cd115ea`. Status: **passed**.
