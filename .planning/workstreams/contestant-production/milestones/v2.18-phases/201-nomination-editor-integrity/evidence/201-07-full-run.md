# 201-07 evidence: phase close (static gates; full run deferred)

HEAD at the gates: `13dd78b67` (plus the scan-entry commit `28d974898`, a test-only file, covered by the re-run tests:typecheck / a11y wiring below). UTC 2026-12-01.

## Per-plan deltas (perm-contestant-nominations; every other project +0)

| Plan | Delta | New title pins |
|---|---|---|
| 201-01 | 0 | — (pgTAP file 61: 14 assertions) |
| 201-02 | 0 | — |
| 201-03 | +3 | three `concurrent:` titles |
| 201-04 | +7 | seven `states:` titles |
| 201-05 | +40 | 16 scan entries × 2 themes (32), 4 phone states × 2 widths (8) |
| 201-06 | +8 | six `locales:` titles, two `keys:` titles |
| **Phase** | **+58** | perm-contestant-nominations expected 106 + 58 = **164** against `tests/e2e-runs/196-full` (773/773 at `94df882d2`), plus the deltas of any phase merged since |

## Applied migrations (locked, immediately before `test:db`)

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -lc "cd /home/user/vaa-wt/p201 && yarn db:reset > …; echo reset=$?; psql … -Atc 'select string_agg(version, chr(44) order by version) from supabase_migrations.schema_migrations'; ls apps/supabase/supabase/migrations; yarn workspace @openvaa/supabase test:db > …; echo testdb=$?; yarn db:lint:sql > …; echo lintsql=$?"
reset=0
00001,00002,00003,00004,00005,00006,00007,00008
00001_initial_schema.sql … 00008_nomination_write_integrity.sql
testdb=0   (Files=67, Tests=3072, Result: PASS)
lintsql=0  (Summary: 0 error(s), 3 warning(s): pre-existing unindexed-foreign-key advisories)
```

## Static gates

| Gate | Exit |
|---|---|
| `yarn workspace @openvaa/frontend test:unit` | 0 (352 files passed, 1 skipped; 9832 tests passed, 33 skipped) |
| `yarn turbo run test:unit --continue` | 1: 26 of 27 tasks pass. The one failure is `@openvaa/dev-seed` `tests/integration/default-template.integration.test.ts`, whose guard fails because `SUPABASE_URL` is unset: this worktree has no root `.env` (environmental; dev-seed is untouched by the phase) |
| `yarn assert:unit-coverage`, `yarn test:unit:tests`, `yarn test:unit:infra` | 0, 0, 0 |
| `TURBO_ENV_MODE=loose yarn lint:check` (both typechecks, `typecheck:tests`, comment hygiene, a11y-scan wiring, migrations frozen and every other assert of the chain) | 0. Its 3 warnings are pre-existing and in untouched files |
| `yarn format:check` | 1: `apps/docs/src/routes/(content)/developers-guide/quick-start/+page.md` only, a pre-existing file the phase does not touch (out of scope) |
| `yarn workspace @openvaa/supabase test:db` | 0 |
| `yarn db:lint:sql` | 0 |
| `yarn check:schema-equivalence` (201-01) | 0 (EQUAL) |

## Full run: deferred at phase execution (wave-B execution rules); made on the merged tree, see § Wave B final full run

`flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/201-full --no-db-reset --no-watch'` on the merged wave tree after a locked `yarn db:reset`, by the orchestrator, preceded by the deferred red runs of 201-03 (A, B), 201-04, 201-05 and 201-06 (commands in each evidence file).

PHASE_E2E: recorded under § Wave B final full run below (green).

## Wave B close (2026-12-02)

**Red-first browser runs not shown.** Per the operator's ruling of 2026-12-02 (`.planning/v2.18-OPERATOR-DECISIONS-2026-12-01.md` § 5), the perm-chain red-first runs of this phase (201-03 A and B, 201-04, 201-05, 201-06) are not shown in a browser; their unit and component tests were seen red first. Covering green run: `tests/e2e-runs/waveB-201fix-perm-closed-2`, `--project perm-closed-project`, 872/872, exit 0, no void marker.

**Voter constituency guard** (operator ruling § 5, commit `5eeccd496` "fix(201): disable the voter's Continue for a constituency that implies no election"). On `/constituencies`, with a constituency group chosen first and several elections, Continue now also needs the selection to imply at least one constituency; it reuses the selector's `selectionComplete` and the page's existing deduped id set, with no matching logic of its own. No voter sentence was added: the contestant page's no-election sentence is worded for a candidate or an organization, so it is not a reuse. New `apps/frontend/src/routes/(voters)/constituencies/page.svelte.test.ts`: the no-election case was red before the fix (`button.disabled` false), its control green; after the fix 2/2. Frontend unit suite 10133 passed, 33 skipped; `yarn workspace @openvaa/frontend check` 0 errors, 0 warnings.

Targeted green runs at `5eeccd496`, clean tree, each `tests/scripts/e2e-run.sh --no-db-reset --no-watch --project <p>` under the lock, all exit 0, no void marker, 0 failed, 0 did not run. These are the non-perm voter projects that walk through the constituency page (the base dataset sets no constituency group chosen first, so they exercise the unchanged path; `perm-startfromcg` and the other perm projects that reach the page are covered by the perm chain only):

| Run dir (`tests/e2e-runs/…`) | Project | Passed |
|---|---|---|
| `waveB-voterguard-voter-journey` | `voter-journey` | 2 |
| `waveB-voterguard-voter-journey-mobile` | `voter-journey-mobile` | 1 |
| `waveB-voterguard-a11y-smoke` | `a11y-smoke` | 20 |
| `waveB-voterguard-voter-alliance` | `voter-alliance` | 1 |
| `waveB-voterguard-voter-results-redraw` | `voter-results-redraw` | 5 |
| `waveB-voterguard-voter-pageview-only` | `voter-pageview-only` | 1 |
| `waveB-voterguard-cold-entry-dataroot` | `cold-entry-dataroot` | 3 |
| `waveB-voterguard-eperm07-term-trigger` | `eperm07-term-trigger` | 1 |
| `waveB-voterguard-performance` | `performance` | 1 |

Test-count delta of the guard: 0 in every E2E project (unit test only).

## Wave B final full run (2026-12-02)

PHASE_E2E=green

- **Run:** `tests/e2e-runs/waveB-final-full`, `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/waveB-final-full --no-db-reset --no-watch` (no `--project`) under the shared E2E lock, on branch `gsd/v2.18-wave-b-merge`. Run HEAD `f76480489`; its code is that of `5eeccd496`, the last code commit (the commits after it change `.planning/` only). Started 2026-12-02T11:06:31Z, ended 11:56:40Z (49.1 min, 3 workers).
- **Result:** 872 passed, 0 failed, 0 flaky, 0 skipped, 0 did not run (`results.json` stats: expected 872, unexpected 0, flaky 0, skipped 0). Wrapper exit 0, no `VOID-host-suspend.txt`. Migrations 00001–00010 applied, equal to the tree's (`00008_nomination_write_integrity`, `00009_project_default_locale`, `00010_candidate_mail_locale_and_brand`).
- **Baseline:** `tests/e2e-runs/196-full`, 773/773 at `94df882d2`.
- **Reconciliation**, per project from the two runs' `results.json`. Every project not listed has the same count in both runs:

| Project | 196-full | waveB-final-full | Delta | Named delta (source) |
|---|---|---|---|---|
| `perm-contestant-nominations` | 106 | 164 | +58 | Phase 201: 201-03 +3, 201-04 +7, 201-05 +40, 201-06 +8 (`201-07-full-run.md`) |
| `voter-locale-prefix` | 0 | 3 | +3 | Phase 202: 202-02 (`202-06-full-run.md`) |
| `candidate-mail` | 0 | 3 | +3 | Phase 203: 203-04 (`203-04-SUMMARY.md`) |
| `client-error-reporting` | 0 | 5 | +5 | Phase 204: 204-03 (`204-04-full-run.md`) |
| `perm-candidate-editing` | 0 | 28 | +28 | Phase 205: 205-01..06 (`205-07-full-run.md`) |
| `data-setup-perm-candidate-editing` | 0 | 1 | +1 | Phase 205: 205-01 |
| `data-teardown-perm-candidate-editing` | 0 | 1 | +1 | Phase 205: 205-01 |
| **Total** | **773** | **872** | **+99** | 58 + 3 + 3 + 5 + 30 |

Every project's actual delta equals its named delta; no project differs.

- **Dev-server log scans** (`tests/e2e-runs/waveB-final-full/devserver.log`, 8554 lines): `but this build's base locale is` 0 lines; `project_default_locale answered no value` 0; `reading 'map'` 0; `"msg":"Client error"` 7 lines, all probe lines of `client-error-reporting` (see the Phase 204 evidence), 0 non-probe findings; `"msg":"Client error reports dropped"` 0. Vite's `[Unhandled error]` / `[Unhandled rejection]` client lines: 21, of which 7 are the same probes and 14 are `AbortError: The play() request was interrupted …` rejections of a media element (the reporter drops an `AbortError` by design, so they produce no `Client error` record).
- **Earlier wave B runs on the merged tree:** `waveB-full-1`, `waveB-full-2` (red; diagnosed and fixed by the commits listed below), `waveB-201fix-perm-closed-1` (red), `waveB-201fix-perm-closed-2` (`--project perm-closed-project`, 872/872, exit 0, no void marker), then the red-first and voter-guard runs recorded in the plans' evidence files (operator decisions 2026-12-01 § 5).

### Phase 201 on this run

- **Covering runs:** this full run is the covering green run of 201-01..06 (their targeted runs were deferred under the wave B rules); `perm-contestant-nominations` 164 = 106 + 58, every new title pin (`concurrent:`, `states:`, the new scan entries in both themes, the phone titles, `locales:`, `keys:`) present and passed.
- **Wave B fix commits touching this phase's code or specs:**
  - `00447da3a` fix(201): read the forwarded message as the status region speaks it (fixture `contestantNominationEditor.fixture.ts`)
  - `82c757f33` fix(201): expect the closed-list card under its Finnish names in fi (`perm-contestant-nominations/locales.spec.ts`)
  - `bea6a045c` fix(201): keep a chosen-first constituency that implies no election (`ConstituencySelector.svelte`, with a unit case red first)
  - `bf615aa54` fix(201): find each hinted parent option from inside the option (fixture)
  - `5eeccd496` fix(201): disable the voter's Continue for a constituency that implies no election (voter `/constituencies` page, unit test red first; operator ruling § 5)
- - **Frontend unit suite on the same tree** (`yarn workspace @openvaa/frontend test:unit` at `f76480489`, run at this close): 373 files passed, 1 skipped; 10133 tests passed, 33 skipped; exit 0. The repository-wide `yarn test:unit`, `test:db` and `db:lint:sql` were not re-made at this close (no database is touched by it); the database legs were green on each phase branch (see the gates above) and the merged tree's migrations applied cleanly in the full run.

### Not covered by the browser

- The red-first browser runs of 201-03 (A, B), 201-04, 201-05 and 201-06 are **not shown**: they would pull in the perm chain, and the operator's ruling of 2026-12-02 (`.planning/v2.18-OPERATOR-DECISIONS-2026-12-01.md` § 5) limits red-first runs to the projects outside it. Their unit and component tests were seen red first; the browser tests are shown green only.
- The UI-contract reads no browser can make stay carried to Phase 206 (ROADMAP § Phase 206, "Carried from Phase 201"); the items the phase left open stay in `.planning/todos/pending/2026-12-01-201-nomination-editor-items-left-open.md`.
