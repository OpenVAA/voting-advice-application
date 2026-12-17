# Phase 269: Plan Check

**Checked:** 2026-12-17, inline (no subagent tool in the planning session), against `269-CONTEXT.md`, `269-OPERATOR-ROUND.md`, ROADMAP § Phase 269 and its standing rules, REQUIREMENTS STATIC-02..06, CLAUDE.md.
**Structure:** `gsd-sdk query verify.plan-structure` valid for 269-01..05, no errors, no warnings.
**Verdict:** **PASSED** after one revision round (iteration 1: 3 findings, all fixed; iteration 2: none).

## Requirement coverage

| Req | Plans | Status |
|---|---|---|
| STATIC-02 | 02 (pins), 04 (docs), 05 (record) | covered |
| STATIC-03 | 01 (constant, parity test, guard/probe), 04 (docs), 05 | covered |
| STATIC-06 | 02 (logo, five keys), 03 (pool check), 04 (overlay docs), 05 | covered |
| STATIC-04 | — | **held** on v2.20 BRAND-01/02 (not in `HEAD`; CONTEXT § Held, operator round Q6) |
| STATIC-05 | — | **held**, as STATIC-04 |

## Success criteria

| # | Criterion | Plan(s) | Status |
|---|---|---|---|
| 1 | exactly five keys; `appVersion` static; `dataAdapter` gone | 01, 02 | covered |
| 2 | page size one constant; unit test vs `config.toml` and hosted settings, seen failing | 01 | covered (in-test mismatch fixture + planted `49999` edit + planted-copy guard run) |
| 3 | per-project theme and font | — | held (STATIC-04/05) |
| 4 | pool refusal; overlay docs; green full run | 03, 04, 05 | covered (refusal in the application tier at Q1 ★; full run `269-full` vs `268-full`) |

## Dimensions

- **Standing rules:** red-first and negative controls in every test task; targeted runs per plan with counts from `E2E-EXPECTED.json`, delta 0, titles pinned against `268-full`; full run in the final plan; comment hygiene restated; no new string (no locale work); no migration; single-project deployments unchanged (`deploy-nuortenvaalikone` overlay sets only `admin.email`, `supportedLocales`).
- **Dependencies and waves:** linear 01 → 02 → 03 → 04 → 05. 02 and 01 share `resolveStaticSettings.ts`; 03 and 01 share `supabaseAdminWriter.ts`; every plan's targeted runs use the one shared stack, so no two plans run concurrently.
- **Scope:** 2–3 tasks per plan; files listed match the tasks.
- **Reversibility:** every ★ undoable by restoring a key or a check; no schema change.

## Revision round 1 findings (fixed)

1. **269-02 Task 2 verify** grepped `publisherLogo` in `AppLogo.svelte` excluding lines with `appCustomization`: the rewritten doc comment names `publisherLogo` on its own line and would have failed a correct tree. Now: no `staticSettings` in the component.
2. **269-04 Task 2 verify** forbade `dataAdapter` anywhere under `apps/docs`, which Task 1's removed-key sentence on the static-settings page requires. Now excludes that page.
3. **269-03** depended only on 269-01 while placed in wave 3; now depends on 269-01 and 269-02 (the shared E2E stack makes the order real).

Also fixed during writing: 269-01's gate-test command (the guard tests run in workspace `@openvaa/repo-gates`), the `config.toml` acceptance line, and planning references removed from product-docs instructions in 269-04.

## Residual risks (accepted)

- A direct RPC call can still store a pool-external locale (never served). Q1's non-★ answer closes it with a migration.
- An upstream deployment, other than `deploy-nuortenvaalikone`, whose overlay sets `publisherLogo` fails its next build with a named message (Q2/Q3).

## Independent check, round 2

**Checked:** 2026-12-17 by an independent plan-checker; revised in revision mode (targeted edits, no re-plan). Every ★ operator-round choice and the hold of STATIC-04/05 are unchanged. `269-VALIDATION.md` updated to match.

| # | Issue | Resolution |
|---|---|---|
| 1 | BLOCKER 269-01 T2: the `dataAdapter` grep matched `scripts/fixtures/assert-no-candidate-app-names.input.ts:12` (a fixed self-test input) and the stale TSDoc of `packages/app-shared/src/utils/fetchAllRows.ts:37` | `fetchAllRows.ts` added to 269-01 (`files_modified`, Task 1 step 5 rewrites the `@param options.pageSize` TSDoc to name `SUPABASE_PAGE_SIZE`; Task 1 verify and acceptance include it). Task 2's verify and acceptance greps are scoped to the hosted-settings guard paths (`scripts/lib`, `scripts/assert-hosted-settings-parity.mjs`, `scripts/fixtures/hosted-settings-parity`, `scripts/tests/hostedSettingsParityGate.test.ts`, `infra/scripts`), and the acceptance says why the candidate-app fixture is excluded and must not change. |
| 2 | BLOCKER 269-03 T1: the planted control pool `['en','fi']` leaves the agreement case green | The plant is now the derived pool without the subset's default (`['en','sv']` for the shipped pool): the stored default is dropped and the default falls back, so `effectiveProjectLocales` answers differently and the case is red. The plan states that a plant keeping both subset entries is not a control, and the plant is undone from a scratch copy (a `git checkout` would discard the uncommitted case). |
| 3 | BLOCKER 269-01 scope: 21 files, Task 2 with 15 across three subsystems | The `dataAdapter` removal from `staticSettings.ts`, `staticSettings.schema.ts`/`.test.ts` and `resolveStaticSettings.ts`/`.test.ts` moved to 269-02 Task 2. 269-01 is now 17 files: Task 1 seven (constant, parity test, readers, `config.toml`, `fetchAllRows` TSDoc), Task 2 ten in one subsystem (guard and probe share the renamed line reader, so they change in one commit; a split would leave one importing a removed file). Build stays green between plans: 269-01 leaves `staticSettings.dataAdapter` defined and unread (truth and acceptance pin that nothing outside `packages/app-shared/src/settings` names it), 269-02 removes it. 269-02 restructured so each task keeps the build green: Task 1 = `appVersion` pins + AppLogo two tiers (removes the last `staticSettings.publisherLogo` reader), Task 2 = `dataAdapter` and `publisherLogo` leave schema/defaults/resolver + the five-key pin (now written and committed in the same task), with `yarn build` in its verify. 269-02 `requirements` gains STATIC-03. |
| 4 | 269-02 T3: add `contestant-entry-phone` (header logo geometry) | Added: `tests/e2e-runs/269-02-contestant-entry-phone`, expected 67 from `restack/E2E-EXPECTED.json`; verify loop and acceptance updated (four runs). |
| 5 | 269-01 T3: add a contestant-side project for paged data-provider reads | Added `cold-entry-dataroot-contestant` (1, from `E2E-EXPECTED.json`); four runs. 269-05's targeted-run table becomes 9 runs (4 + 4 + 1). |
| 6 | 269-03: `isValidLocaleSubset` TSDoc names only `set_project_locales` | Task 1 step 3 rewrites it to name `createProject`/`create_project` and `setProjectLocales`/`set_project_locales`; acceptance checks it. |
| 7 | 269-03: integration test is affected — `supabaseAdminWriter.integration.test.ts:220` (`locales:['en'], defaultLocale:'fi'`) becomes a client-side refusal | The "integration file not changed" claim removed. The file is in `files_modified`; Task 1 step 4 keeps the `invalid-locales` assertion, retitles case 2 ("project creation answers each refusal with its own outcome"), adds one comment line that the writer refuses it before any request, and runs the file against the local stack. The execution constraints record that the database `23514` → `invalid-locales` mapping stays covered by the unit case "answers 23514 naming the locales check as the matching outcome" (`supabaseAdminWriter.test.ts` ~2243–2260). |
| 8 | 269-03 truth 3: pool hard-coded in the agreement case | Truth and behaviour now derive the pool from `staticSettings.supportedLocales` and assert it against `isOfferedLocale` (the writers' test), with the subset and the refused code (`'xx'`, asserted not offered) built from it; acceptance forbids a hard-coded pool literal in the new case. |
| 9 | 269-04 T2: `yarn docs:components` regenerates every page | Execution constraints name the generator and tell the executor to keep only the AppLogo page's diff, restore every other path, and record the restored drift (paths) in the SUMMARY as out of scope. |
| 10 | 269-04 T1: fragile grep exclusion | A wording constraint added: in both overlay docs the literal keys appear only in removed-key sentences, every such line contains "fail", and no table row (precedence, five-key) spells a literal key. The verify is now `test -z "$(git grep … | grep -v fail)"`. |
| minor | 269-05 `autonomous: false` with no checkpoint | Set to `true` (no checkpoint is intended; the orchestrator runs it). |

**Dependencies and waves:** unchanged, linear 01 → 02 → 03 → 04 → 05. 02 now truly depends on 01 (it removes the key 01 leaves unread); 03 shares `supabaseAdminWriter.ts` with 01; every plan's targeted runs use the one shared stack.
