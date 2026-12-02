# 202-06 — Phase close: gate, fast checks, deferred full run

PHASE_E2E=deferred (wave-B execution rules: the full run is the orchestrator's, on the merged wave tree). Not `green`; the phase is not marked complete here.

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
