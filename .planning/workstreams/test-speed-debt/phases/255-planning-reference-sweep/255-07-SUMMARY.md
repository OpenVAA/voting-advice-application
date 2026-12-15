---
phase: 255-planning-reference-sweep
plan: 07
subsystem: packages comments (app-shared, argument-condensation, question-info, shared-config, dev-seed)
tags: [comment-hygiene, sweep, ledger, comments-only]
requires:
  - phase: 255
    plan: 01
    provides: "tools/census.mjs, tools/comments-only.mjs"
  - phase: 255
    plan: 02
    provides: "tools/ledger.mjs"
  - phase: 255
    plan: 06
    provides: "the rewrite patterns and the simulate recording shape"
provides:
  - "zero canonical-row comment references under packages/"
  - "ledger/255-07.json: 107 entries in 32 files, verified against 55af9b5b7^..HEAD"
affects: [255-08, 255-09, 255-10]
tech-stack:
  added: []
  patterns:
    - "every rewrite keeps the block's line count (107 lines in, 107 out), so no line citation moved"
    - "a review finding's history (CR-01..04, WR-01..06) becomes the property the test holds, stated conditionally or in the present tense"
    - "a stripped-reference remnant (`per —`, `enforcement (.3)`) is found by reading and repaired"
key-files:
  created:
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/ledger/255-07.json
    - .planning/workstreams/test-speed-debt/phases/255-planning-reference-sweep/artefacts/255-07-reading.txt
  modified:
    - 32 source files under packages/ (comments only)
key-decisions:
  - "The three LLM comments state the open prompt-injection risk (candidate text with system-role authority in argument condensation; admin-written text only in question-info) in place of the pending todo's path; the todo is still in .planning/todos/pending"
  - "`TEST D`..`TEST G` labels in the dev-seed tests stay, as plan 06 kept `TEST A`..`TEST C` in pgTAP; the generator tests' local `acceptance criteria (a)–(e)` list (spelled out in ElectionsGenerator.test.ts) stays"
  - "Nine files outside the plan's list were edited for references found by reading, so N = 23 + 9 = 32"
requirements-completed: [SC-1, SC-2]
metrics:
  duration: "about 50 min"
  completed: 2026-12-15
---

# Phase 255 Plan 07: packages/ Summary

**The 92 canonical-row comment hits in the batch's 23 files are rewritten as the constraints they stood for. That is 74 gate-row occurrences and 18 escape-row hits on 14 lines. In `projectScopingGate.test.ts`, the review-finding history (CR-01 to CR-04, WR-01 to WR-06, `161-REVIEW.md`, `161-16` to `161-19`) is restated as the properties the tests hold. The LLM comments now state the open prompt-injection risk. Reading found 9 more files carrying `162-07b`, `S-5`, `W2`, `phase-164` and stripped-reference remnants, and those were rewritten too. All 32 changed files compare equal under `comments-only.mjs`. The census is zero for `packages/`, the ledger verifies, and all four workspaces' gates are green. The dev-seed integration test executed. No served file changed, so no E2E run was needed.**

- **Base:** `3af0b99a9` (`BASE`, the commit before the first `style(255-07)` commit, `55af9b5b7^`)
- **Head of the sweep:** `9b6d9fa9c`

## Tasks

| # | Task | Commits | Evidence |
|---|------|---------|----------|
| 1 | Rewrite the batch's comments | `55af9b5b7`, `9b6d9fa9c` | `comments-only.mjs --base 55af9b5b7^ --nonempty --expect-files 32 -- packages`: 32 equal. `census.mjs --assert-zero -- packages`: 0. `--citations --check 55af9b5b7^`: 4 citations into changed files, 0 broken |
| 2 | Gates, ledger and overlap | the docs commit | See below |

The second style commit (`9b6d9fa9c`) restates one more narrative block in `default-template.integration.test.ts`. I found it while running the gates. It sits in the guard-of-the-guard docblock, inside the header's reading window: "skipped in CI and the job went green" became "skips in CI and the job goes green", and "now provides" became "provides". The file was already in the batch.

## The work queue and the result

At the base, `census.mjs --list -- packages` returned 92 genuine comment hits in exactly the plan's 23 files: 74 from the gate rows and 18 from the escape rows. Both match the plan's figures: the escape hits sit on 14 lines in 10 files, as its 14 escape-row lines predicted. No file was added and none dropped out. After the sweep: 0.

| File (under `packages/`) | Hits before | After | Overlap |
|---|---|---|---|
| `dev-seed/tests/projectScopingGate.test.ts` | 35 (G8 ×27, G10 ×6, E1 `161-REVIEW.md` ×2) | 0 | |
| `dev-seed/src/supabaseAdminClient.ts` | 6 | 0 | V |
| `dev-seed/tests/edgeEnvDefaultsGate.test.ts` | 6 (incl. E6 `D2`) | 0 | |
| `app-shared/src/data/schemas/storedSettings.schema.ts` | 5 (incl. E1, E5 `decision **C5`, E8 `C5(b)`) | 0 | V, M |
| `dev-seed/src/writer.ts` | 4 | 0 | V |
| `dev-seed/tests/auditBaselineShape.test.ts` | 4 (incl. E4 `T-163-16`, E5 `criterion 4`, E8 `L3(a)`) | 0 | |
| `dev-seed/src/templates/e2e/perm/perm-closed-project.ts` | 3 | 0 | V |
| `dev-seed/tests/ciSecretScanFlags.test.ts` | 3 (incl. E5 `criterion-3`) | 0 | |
| `dev-seed/tests/supabaseAdminClient.test.ts` | 3 (incl. E5 `finding F20`) | 0 | |
| `dev-seed/tests/template/permittedKeys.test.ts` | 3 (E4 `T-144-11`, E7 `RES-7` ×2) | 0 | A |
| `argument-condensation/src/core/condensation/condenser.ts` | 2 | 0 | |
| `dev-seed/src/emitters/latent/centroids.ts` | 2 (E5 `Pattern S-1`, `Pitfall-1`) | 0 | |
| `dev-seed/src/template/schema.ts` | 2 | 0 | |
| `dev-seed/src/template/types.ts` | 2 | 0 | |
| `dev-seed/tests/integration/default-template.integration.test.ts` | 2 | 0 | V |
| `dev-seed/tests/writer.test.ts` | 2 | 0 | |
| `shared-config/prettier.config.mjs` | 2 | 0 | |
| `app-shared/src/data/schemas/storedSettings.schema.test.ts` | 1 | 0 | V, M |
| `app-shared/src/logging/logger.test.ts` | 1 | 0 | |
| `dev-seed/src/templates/e2e/perm/perm-hide-category-tags.ts` | 1 (E5 `finding F9`) | 0 | |
| `dev-seed/src/templates/e2e/perm/perm-hide-election-tags.ts` | 1 (E5 `finding F9`) | 0 | |
| `dev-seed/src/templates/index.ts` | 1 | 0 | V |
| `question-info/src/core/infoGeneration.ts` | 1 | 0 | |
| **Total** | **92** | **0** | |

32 files changed: 107 lines in, 107 out.

Left as written (D-02, D-24):
- `core/src/id/compareIds.ts` (`UTF-16`) is allowlisted.
- `Question 1` in `infoGeneration.ts:25` is allowlisted.
- The dev-seed fixture names (`AA-n`, `EL-n`, `CG-n`, `BA-1`, `SW-1`) and `D8` in `assets.test.ts` are allowlisted.
- These test titles and strings stay as written: `describe('the owner rule closes CR-04 ...')`, `it('reports both shapes CR-04 named ...')`, the `'... this is the CR-02 shape'` message, `it('resolves organizationId ... now that RES-7 is closed ...')`, `describe('reopening the project (162.1 D-19)')`, `it('throws T-58-07-02 ...')`, the integration test's `DX-03`, `NF-01` and `TMPL-03` titles and messages, and every `TMPL-`/`GEN-` title.

## Rewrite patterns

1. **A review finding's history becomes the property the test holds.** This was most of `projectScopingGate.test.ts`.
   - Before: `// CR-01. Every matcher spelled its member operator \??\., which is JAVASCRIPT's optional-chaining set. ... this.supabase!.from('elections') was UNCOUNTED at every position: no site yielded, so check 3 never fired ...`
   - After: `// A member operator spelled \??\. covers only JAVASCRIPT's optional-chaining set. ... Under such a matcher this.supabase!.from('elections') is UNCOUNTED at every position: no site yields, so check 3 never fires ...`
   - Before: `// WR-03 corrected the claim this used to rest on. It read "No source-level rule CAN tell ..." — an impossibility ... WR-04 corrected the scope in the same edit: ...`
   - After: `// The limitation is a COST, not an impossibility. A source-level rule CAN tell ... And the false positive's scope is EVERY const x = this.supabase.<scalar-member>; ...`
   - Before: `` `161-REVIEW.md` names that failure mode WR-04 and measured it — the three bucket shapes deleted ... left the self-test ... at exit 0. ``
   - After: `` Measured: deleting the three bucket shapes from `violation.fixture.ts` leaves the self-test matching its committed expectation at exit 0. ``
   - Every measured number survives: 54 live `!.` occurrences, twenty controls with five un-held, SIX phrases, the probe file's zero violations.
2. **A decision id becomes nothing when the sentence already says it.** `(162.1 D-21)`, `(D-19)` and `(162.1 D-15)` ×5 are dropped in `writer.ts`, `supabaseAdminClient.ts`, `schema.ts`, `types.ts`, `templates/index.ts`, `writer.test.ts` and the integration test. Each sentence already states the rule (openness is set last; teardown reopens; UUID object names). In `writer.ts:205`, `(D-20)` sat after `its UUID whitelist` and was dropped the same way.
3. **A todo path becomes the open issue (D-03 e).**
   - Before (`condenser.ts:389`): `The fix (template in instructions, comments in a user message) is tracked in .planning/todos/pending/2026-10-03-llm-move-system-template-to-instructions.md.`
   - After: `..., so untrusted text runs with system-role authority here, an open prompt-injection risk until the template moves to instructions and the comments to a user message.`
   - `infoGeneration.ts:126` now says the exposure is limited to admin-written text and stays open until the template moves to `instructions`.
4. **History in a schema docblock becomes the current state.**
   - Before (`storedSettings.schema.ts:19`): `That record was emitted at the warn level when this comment was written; decision **C5(b)** moved it to error in 157.1-03, ... The warn tier is now empty tree-wide, and deliberately so — see 157.1-OVER-DISCLOSURE-AUDIT.md § "..."`
   - After: `That record is logged at the error level, because a JSONB column that does not match its schema is a data defect a production operator has to act on; the warn tier is deliberately empty tree-wide.`
   - The same block's `Requiring the two fields made ... silently discarded` is now conditional (`would make ... would silently discard`). The measured `perm-1e1cg1co` evidence is kept.
5. **A planning criterion or threat id becomes what it guards.** `auditBaselineShape.test.ts`: `Locked decision D-L3(a) and roadmap criterion 4 both say ...` became `The accepted baseline must be "recorded as an accepted baseline with severities".` `Threat T-163-16 in the plan's register is exactly this` became `That bypass is exactly the threat this assertion mitigates`. In `ciSecretScanFlags.test.ts`, `the criterion-3 plant` became `the planted evidence token`. `every observed-run criterion in Phase 163` became `Every proof that rests on an observed CI run`.
6. **A phase's deliverable becomes the protection.** `edgeEnvDefaultsGate.test.ts`: `Phase 155's durable deliverable is not the seven environment defaults it removed; ... Decision D-D2 rejected fixing the seven sites WITHOUT a guard ...` became `The durable protection is not the absence of environment defaults from today's Edge Functions; ... A clean tree WITHOUT a guard does not stay clean ...`. `phase 144's fix (commit b410d3a90) carried across` now points at `ciTypecheckGate.test.ts`, which asserts its links the same way. The quotation of the forbidden `Deno.env.get('X') || fallback` shape stays inside the comment, which the guard excludes structurally. `assert:edge-env-defaults` is green.
7. **A one-letter-prefix id becomes its content (D-35).** `(Pattern S-1)` became `so the output is deterministic for a seed`. `the boxMuller Pitfall-1 clamp` became `` the `boxMuller` `Math.log(0)` clamp ``, the clamp `gaussian.ts` documents. In `project.ts`, `the S-5 defensive narrowing pattern` became `the defensive narrowing of extractChoiceIds`.

## Citations handled (D-04, D-26)

- `census.mjs --citations --check 55af9b5b7^`: 4 citations into changed files, 0 broken. The basename citations are `writer.ts:174-181` (from `supabaseAdminClient.ts:841`), `schema.ts:35-41` (from `storedImage.schema.ts:19`) and `supabaseAdminClient.ts:178` (from `permittedKeys.test.ts:280`).
- Every block kept its line count, so none moved.

## Found by reading (D-35)

`artefacts/255-07-reading.txt` lists 9 files. N = 23 + 9 = 32.

- **Files edited only because reading found something:**
  - `dev-seed/src/emitters/latent/project.ts:212`: `S-5`. The plan's note flagged it.
  - `dev-seed/src/emitters/latent/latentEmitter.ts:37`: `Closure-scoped per —`, a remnant of a stripped reference.
  - `dev-seed/src/emitters/latent/latentTypes.ts:42`: `Lives in the emitter closure per —`, the same remnant.
  - `dev-seed/src/generators/NominationsGenerator.ts`: `enforcement (.3):` (a remnant), and `it used to be stated a second time on candidates.organization_id, and 162-07b removed that column` together with the "legacy workaround" history.
  - `dev-seed/tests/generators/CandidatesGenerator.test.ts:77,86`: `162-07b's reclassification`, `Since that plan`, and `the phase-164 cast census` (G1 needs a space and misses the hyphen).
  - `dev-seed/tests/generators/FactionsGenerator.test.ts:6`: `since 162-07b`.
  - `dev-seed/tests/generators/NominationsGenerator.test.ts:93`: `since 162-07b`, plus the legacy-workaround history.
  - `dev-seed/tests/latent/clustering.integration.test.ts:160`: `W2 lock`, a short letter-digit id.
  - `dev-seed/tests/pipeline.test.ts:33`: `default count = 0 per —`.
- **Inside batch files, beyond the flagged tokens:**
  - `template/schema.ts:99`: `sets it to false per — Playwright specs`, a remnant.
  - `perm-closed-project.ts:4`: `PERMFU-04/05`, `Before this template ...` and `discharges WINDOWS.md 268`.
  - `perm-hide-*-tags.ts`: `the forthcoming ... positive control`, which is stale because both specs carry the positive control.
  - `supabaseAdminClient.ts:778`: `created before 162-07`, `the moment 162-08 starts reading the column` and `the cause three plans back`.
  - `ciSecretScanFlags.test.ts:22`: `The plan's acceptance criteria run that one structurally against the parsed YAML instead`. No such structural check exists in the repository: `git grep paths-filter` shows no test of the secret-scan job. The comment now says that the property stays unasserted here, since the workspace has no YAML parser.
  - `integration test:11, 167, 317, 514`: `since 162-07b`, `stay intact per)`, `THE ORGANIZATION ASSERTION THAT STOOD HERE IS RETIRED ... 162-07b removed` and `VERIFIED:`. Also lines 53 and 55, in `9b6d9fa9c`.
  - `permittedKeys.test.ts:131-147`: `This test used to record the collision as OPEN`, `open since 2026-08-23`, `162-07b removed`, `Measured before the fix` and `the closure claim RES-7 needs`.
  - `supabaseAdminClient.test.ts:175`: `The former toContain('id')` was history and became conditional.
  - `projectScopingGate.test.ts`: the `review` narrative at 669, 1680, 1682, 1774, 1970 and 2040 (`the ninth review`, `eight times in eight spellings`, `the decision the review asked for`, `corrected sentence`). Also `rather than the four the invariant was written against`, `It used to skip utils/`, `sat in that gap`, `Both walks now descend`, `The guard now decides`, `The review named the first`.
- **Seen and left:**
  - `collectionNames.ts:17` (`MOVED here from ...`) is outside every block read. It is recorded for plan 10's found-after-close todo.
  - The generator tests' header `acceptance criteria (a)–(e)` refers to the list spelled out in `ElectionsGenerator.test.ts`. It is a local test-coverage list, not a planning citation.
  - `Pattern analog:` lines in the latent emitter headers name a code file, not a planning id.
  - `VERIFIED at migration line 1934-1936` in `supabaseAdminClient.ts:922` cites code.

## Gates (D-10)

| Gate | Result |
|---|---|
| `yarn build` | exit 0 (14 tasks, 0 cached: the comment edits changed the input hashes) |
| `@openvaa/app-shared` typecheck / lint / test:unit | 0 / 0 / 0: 22 files, 353 tests |
| `@openvaa/argument-condensation` typecheck / lint / test:unit | 0 / 0 / 0: 6 files, 31 tests |
| `@openvaa/question-info` typecheck / lint / test:unit | 0 / 0 / 0: 2 files, 22 tests |
| `@openvaa/dev-seed` typecheck / lint | 0 / 0 |
| `DEV_SEED_INTEGRATION_REQUIRED=1 scripts/stack-slot.sh exec yarn workspace @openvaa/dev-seed test:unit` (stack up) | exit 0: 85 files, 1376 tests passed, 0 skipped. **The integration test executed.** A verbose rerun of the file passed 3 of 3, with `[NF-01] seed step elapsed: 10517 ms`, the operation budget and the anon-RLS read |
| `yarn format:check` (the `@openvaa/shared-config` Prettier config's gate) | exit 0 |
| `yarn assert:comment-hygiene` | exit 0: 2967 files, 0 violations |
| `yarn assert:edge-env-defaults` (key link) | exit 0: 84 files, 0 violations |
| `census.mjs --assert-zero -- packages` | 0 |
| `comments-only.mjs --base 55af9b5b7^ --nonempty --expect-files 32 -- packages` | 32 equal |
| `ledger.mjs verify --ledger ledger/255-07.json --base 55af9b5b7^ --head HEAD` | `verify: OK`: 107 applied, 32 identical |

## E2E position

The dev-seed templates and writer, and the app-shared settings schema, feed every seeded project. All of them compare equal under the comment-free TypeScript printer, so nothing they emit changed. Under D-06, D-13 and D-15, no targeted run was needed and none was made.

Against `254-final` the expectations are:
- per-project deltas 0;
- 1034 tests in 139 projects;
- the title multiset unchanged, because no string or title was edited.

## Overlap (simulate)

I ran `git fetch` for the three branches. The voter and admin tips have moved since plan 05:
- V: `f34976390` (was `6d773006b`)
- A: `309ebcf62` (was `93b14db25`)
- M: `4a95dcd7c`

`ledger.mjs simulate --ledger ledger/255-07.json --branch ...` then ran at `9b6d9fa9c`. "Pre-sweep raw" is the same `git merge-file` count with `55af9b5b7^`, this plan's base, as the HEAD side. A recount with HEAD as that side reproduced simulate's raw column in every row.

| Branch | Path (under `packages/`) | Raw | Normalised | Pre-sweep raw |
|---|---|---|---|---|
| V | `app-shared/src/data/schemas/storedSettings.schema.test.ts` | 1 | 1 | 1 |
| V | `app-shared/src/data/schemas/storedSettings.schema.ts` | 1 | 1 | 1 |
| V | `dev-seed/src/emitters/latent/project.ts` | 0 | 0 | 0 |
| V | `dev-seed/src/supabaseAdminClient.ts` | 0 | 0 | 0 |
| V | `dev-seed/src/templates/e2e/perm/perm-closed-project.ts` | **2** | 1 | 1 |
| V | `dev-seed/src/templates/index.ts` | 0 | 0 | 0 |
| V | `dev-seed/src/writer.ts` | 2 | 2 | 2 |
| V | `dev-seed/tests/integration/default-template.integration.test.ts` | 0 | 0 | 0 |
| A | `dev-seed/tests/pipeline.test.ts` | 0 | 0 | 0 |
| A | `dev-seed/tests/template/permittedKeys.test.ts` | 0 | 0 | 0 |
| M | `app-shared/src/data/schemas/storedSettings.schema.test.ts` | 1 | 1 | 1 |
| M | `app-shared/src/data/schemas/storedSettings.schema.ts` | 2 | 2 | 2 |

The paths and totals per branch are:
- V: 8 of the 32 ledger paths, raw 6, normalised 5, pre-sweep 5.
- A: 2 paths, raw 0, normalised 0, pre-sweep 0.
- M: 2 paths, raw 3, normalised 3, pre-sweep 3.

**The sweep adds one raw conflict hunk**, on V in `perm-closed-project.ts`. The voter branch inserts a branding paragraph directly above the `⚠ ... reopens it (D-19)` line, which the sweep rewrote. The ledger's normalisation absorbs that hunk: normalised 1 equals pre-sweep 1. The remaining hunk in that file, and every other hunk in the table, predate the sweep. They come from this branch's earlier phases against the branches' own edits.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Completeness, D-35] Unflagged references, remnants and narrative rewritten in 9 files outside the plan's list**
- **Found during:** Task 1, reading `emitters/latent/` as the plan asked and searching for the shapes the brief named (`NNN-NNx`, letter-digit ids, `phase-N`, stripped-reference remnants)
- **Fix:** See "Found by reading". The files are listed in `artefacts/255-07-reading.txt`, so `--expect-files` is 32.
- **Commit:** `55af9b5b7`

**2. [Rule 1 - Bug] Stale or false claims in swept blocks**
- **Issue:** Three claims were wrong:
  - `perm-hide-*-tags.ts` called its positive control "forthcoming", but both specs carry it.
  - `ciSecretScanFlags.test.ts` claimed that "the plan's acceptance criteria" check the job structurally, and no such check exists.
  - `storedSettings.schema.ts` described the `warn` level as current at the time of writing.
- **Fix:** Each claim was restated as the code stands.
- **Commit:** `55af9b5b7`

**3. [Rule 2] A second style commit**
- **Issue:** The integration test's guard docblock (lines 53 and 55) still carried past-tense narrative after the first commit.
- **Fix:** I rewrote it in `9b6d9fa9c`, under the same prefix. The verify picks the first `style(255-07)` commit as `B`, so the range covers both commits.

### Notes

- No census allowlist entry was needed.
- `yarn build` reported 0 cached, because the packages' sources changed (comments only).
- The stack was already up (`openvaa-stack-up` was not needed). It was not restarted.
- No E2E run was made, so `clean-raw.sh` was not used.
- The pre-commit hook was not installed. No `.env` or `tests/e2e-runs` file was committed.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: ledger/255-07.json (107 entries), artefacts/255-07-reading.txt (9 paths)
- FOUND: commits `55af9b5b7`, `9b6d9fa9c`
