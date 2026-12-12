# 202-06 — Phase close: gate, fast checks, deferred full run

PHASE_E2E at phase execution: deferred (wave-B execution rules: the full run is the orchestrator's, on the merged wave tree). The merged-tree full run is green: see § Wave B final full run below. The phase itself is marked complete by its verification, not here.

HEAD before this plan's commits: `83c89684f`; formatting fix `0199f974f`. UTC 2026-12-02.

## Gate

- `GATE=197-green` (ROADMAP Phase 197 complete; closed on evidence 2026-11-29).
- SUMMARY files 202-01..202-05 present.
- Sibling red windows: none (siblings 201, 203, 204, 205 finished; this was the only executor).
- Baseline (STATE.md § Progress "Last full run on record"): `tests/e2e-runs/196-full`, 773/773 at `94df882d2`, migrations 00001..00007.

## Migrations (locked)

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -lc 'cd /home/user/vaa-wt/p202 && yarn db:reset && … && yarn workspace @openvaa/supabase test:db'
```

2026-12-02T00:49:40Z – 00:50:31Z. `db:reset` rc 0; applied `00001 00002 00003 00004 00005 00006 00007 00008` = tree `00001_initial_schema … 00008_project_default_locale.sql`; `public.project_default_locale(uuid)` present (the RPC's migration). The shared stack held another branch's `00008` before the reset (see `202-05-column-walk.md`).

## Fast checks

| Check | Result |
|---|---|
| pgTAP `yarn workspace @openvaa/supabase test:db` (locked, after reset) | PASS, `Files=67, Tests=3072` |
| `yarn test:unit` (repo, with root `.env`, locked because dev-seed's integration tier writes to the database) | rc 1: every workspace green (dev-seed 74 files) except frontend: 8 tests in 2 files failed under turbo's concurrent load — see below |
| `yarn workspace @openvaa/frontend test:unit` alone (with and without `.env`) | 355 passed / 1 skipped files, 9857 passed / 33 skipped tests, both times |
| the 2 failing files alone (with and without `.env`) | 159/159 both times |
| `TURBO_ENV_MODE=loose yarn lint:check` | rc 0 (warnings only: dev-seed 15, frontend 1, pre-existing) |
| `yarn format:check` | 202-04's env-var table row was unpadded → fixed in `0199f974f`; remaining warning `developers-guide/quick-start/+page.md` is pre-existing (noted in 202-02) |

The first `yarn test:unit` (no root `.env` in this worktree) failed dev-seed's guard "integration tier … never quietly dropped" (a Supabase answers but `SUPABASE_URL` unset). The root `.env` was copied from the main checkout (git-ignored) and the run repeated; dev-seed then passed.

### Frontend unit tests that fail only under concurrent load (not touched by Phase 202)

`src/routes/contestant/login/page.svelte.test.ts` (2 identity-provider cases) and `src/routes/contestant/register/page.svelte.test.ts` (6 "provider's mode/types" cases): `expected [] to deeply equal [ Array(1) ]` / `leaveByFullLoad` called 0 times. Neither file nor its page is changed on this branch since `94df882d2`. The tests wait with `settle()` = five `Promise.resolve()` turns plus `flushSync()`; the likely cause is a step of the sign-in path that takes more than five microtask turns when the host is loaded. Logged in `deferred-items.md`; the orchestrator's merged-tree `yarn test:unit` will show whether it reproduces.

## Deferred full run (orchestrator, merged wave tree)

```
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/202-full --no-db-reset --no-watch'
```

(on the merged tree the wave's own full-run name applies). Before and after: applied migrations = tree (incl. `project_default_locale`).

| Project | Baseline (196-full) | Phase 202 delta | Source |
|---|---|---|---|
| `voter-locale-prefix` | 0 (new) | +3 | 202-02 (new spec; its red is deferred, to be shown against the pre-redirect parent, `evidence/202-02-e2e.md`) |
| every other project | as baseline | +0 | 202-01, 202-03, 202-04, 202-05 |

Expected total for this phase alone: 776 (773 + 3), plus sibling deltas from their own SUMMARYs.

Log scan of the run's dev-server log: `but this build's base locale is` → expect 0 lines (suite project column `en`, build `en`); `project_default_locale answered no value` (the NULL warning, from the preflight before the suite's project exists) → counted, not judged.

Also deferred from earlier plans: 202-02 reds A–D and covering `--project perm-closed-project`; 202-04 covering `--project perm-closed-project` (also 202-03's); 202-05's `fi`-overlay `voter-locale-prefix` run and served column walk.

## Hand-off

- STATE.md § Carried to later phases: Phases 207/210 bullet (`projects.default_locale = 'fi'`, `BOOTSTRAP_DEFAULT_LOCALE=fi`, `infra/envs/nuorten-2027`).
- Pending todo `.planning/todos/pending/2026-12-02-nuorten-2027-default-locale-fi.md` (target `deploy-nuortenvaalikone`, workstream `nuorten-2027`). The hand-off message to the downstream session was already sent on 2026-12-01 (operator decisions 2026-12-01 § 3), so the todo does not wait for the operator's copy; it is the upstream record, closed when the downstream confirms.
- Todos moved to `.planning/todos/completed/`: `2026-05-30-paraglide-baselocale-vs-runtime-default-divergence.md`, `2026-10-09-175-three-unconnected-default-locales.md`, each with `## Resolution (Phase 202)`.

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

### Phase 202 on this run

- **Covering runs:** this full run covers the deferred covering runs of 202-02, 202-03 and 202-04 (`--project perm-closed-project`, also made green as `tests/e2e-runs/waveB-201fix-perm-closed-2`, 872/872). `voter-locale-prefix` 3 = 0 + 3; every other project +0 from this phase.
- **Log scan (Task 1):** `but this build's base locale is` **0 lines** (expected 0: the suite project's column `en`, the build `en`); the NULL warning `project_default_locale answered no value` **0 lines** (counted, not judged).
- **Migrations before and after:** 00001–00010 applied, equal to the tree's, including `00009_project_default_locale.sql` (this phase's RPC, renumbered at merge).
- **Wave B fix commits touching this phase's code or specs:** `23f94c48e` fix(202): expect a prefixed front page at the bare prefix (`voter-locale-prefix.spec.ts`).
- - **Frontend unit suite on the same tree** (`yarn workspace @openvaa/frontend test:unit` at `f76480489`, run at this close): 373 files passed, 1 skipped; 10133 tests passed, 33 skipped; exit 0. The repository-wide `yarn test:unit`, `test:db` and `db:lint:sql` were not re-made at this close (no database is touched by it); the database legs were green on each phase branch (see the gates above) and the merged tree's migrations applied cleanly in the full run.
  The 8 frontend tests that failed only under turbo's concurrent load on the phase branch (`contestant/login` and `contestant/register` page tests, `deferred-items.md`) passed in this suite run.
### Not covered by the browser

- **202-05 Task 2, the served `yarn dev` column walk, was not made.** Its database half is on record (`evidence/202-05-column-walk.md`: the RPC follows `en → fi → sv` for anon and authenticated), the follow on the served side is held by the unit test `projectDefaultLocale.follow.test.ts`, and the Finnish-overlay run `tests/e2e-runs/waveB-202-05-fi` showed the build/column disagreement line naming `en` and `fi`. No plan covers the served walk itself (the column changed under a running server, the 65 s memo waits, the election-name follower through a temporary election): it is **carried to Phase 206/207** (recorded in ROADMAP § Phase 207, "Carried from Phase 202"), where the column is set to `fi` on a served instance.
- Red A of 202-02 (`voter-prefs-tracking`) was not made: the project pulls in the perm chain (operator ruling § 5). Its rewritten assertion is green in this run.
