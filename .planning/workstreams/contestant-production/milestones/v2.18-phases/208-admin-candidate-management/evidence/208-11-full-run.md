# 208-11 — closing full-suite run

- **HEAD of the run:** `e048af02247054aa0bf7f76c584de3877ac32c17` (`tests/e2e-runs/208-full/head`)
- **Date (UTC):** 2026-12-03, run started 04:33:56Z, ended 05:17:59Z (43.4 min of tests)
- **Baseline:** `tests/e2e-runs/merge-kit3-full`, 872/872 at `5808a4e68`, 135 projects. No later full run is on record in STATE, and no other phase merged into this branch since that baseline.
- **After the run:** one docs-only commit, `ebb438a14` (a row of the hosted-settings docs page, `apps/docs/**`, which no E2E project serves), needed for `yarn test:unit`; no code changed after the run's HEAD.

## Expected counts

| Plan | Project | Delta | Source |
|---|---|---|---|
| 208-02 | `admin-contestants` | +2 | 208-02-SUMMARY § Test-count deltas (2 dataset tests) |
| 208-07 | `perm-candidate-editing` | +4 | 208-07-SUMMARY § reconciliation (`version-guard.spec.ts`: dataset + 3 version tests) |
| 208-09 | `admin-contestants` | +12 | 208-09-SUMMARY § Test-count deltas (6 tests, 3 scans x light and dark) |
| 208-10 | `admin-contestants` | +21 | 208-10-SUMMARY § Test-count deltas (13 tests, 4 scans x light and dark) |
| 208-11 | `admin-contestants` | +0 | the rename test rewritten in place, title now `fields: an admin renames the contestant, and the contestant sees it in the profile, the menu heading and the home greeting without a reload` |
| 208-01, 03, 04, 05, 06, 08 | every project | +0 | their SUMMARYs |

Every other project: +0. Expected total = 872 + 2 + 4 + 12 + 21 = **911**; `admin-contestants` 35, `perm-candidate-editing` 32.

## Database

Lock-held, before the run:

```bash
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'openvaa-stack-up && yarn db:reset && openvaa-stack-up'   # with PUBLIC_PROJECT_ID=00000000-0000-0000-0000-000000000001 exported
```

`select version from supabase_migrations.schema_migrations order by version`, before the run: `00001 00002 00003 00004 00005 00006 00007 00008 00009 00010 00011 00012 00013 00014 00015`, equal to `apps/supabase/supabase/migrations/` (the phase's 00013 audit log and admin RPCs, 00014 service-role definers, 00015 contestant version guard included). The same list after the run.

`yarn workspace @openvaa/supabase test:db` (lock-held, on the reset database): 76 files, 3382 tests, PASS.

## The run

```bash
flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'bash tests/e2e-runs/208-db-check.sh && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/208-full --no-db-reset --no-watch'
```

- **Run dir:** `tests/e2e-runs/208-full`
- **Wrapper exit:** 0 (`wrapper-exit`), no `VOID-host-suspend.txt`, restore ok
- **Totals:** 911 passed, 0 failed, 0 did not run, 0 flaky, 0 skipped (`results.json` stats: expected 911, unexpected 0, flaky 0, skipped 0)

## Reconciliation (per project, from both `results.json`)

| Project | Baseline | Expected | Actual |
|---|---|---|---|
| `admin-contestants` | 0 (new) | 35 | 35 |
| `perm-candidate-editing` | 28 | 32 | 32 |
| the other 134 projects | 844 | 844 | 844, each equal to its baseline |
| **Total** | **872** | **911** | **911** |

136 projects against 135; no mismatch.

## Unit suite

`yarn test:unit` from the repo root, on `ebb438a14`: exit 0 (27 turbo tasks successful; `tests/` 533 passed; `infra/` 936 passed; frontend 382 files passed, 1 skipped). The first run on `e048af022` had one failure, `infra/scripts/hosted-settings-reference.test.ts` (`IDENTITY_MATCH_MASK` not listed on the hosted-settings page), fixed by `ebb438a14`.

PHASE_E2E=green
