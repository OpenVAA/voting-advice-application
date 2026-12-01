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

## Full run: DEFERRED (wave-B execution rules)

`flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/201-full --no-db-reset --no-watch'` on the merged wave tree after a locked `yarn db:reset`, by the orchestrator, preceded by the deferred red runs of 201-03 (A, B), 201-04, 201-05 and 201-06 (commands in each evidence file).

PHASE_E2E=deferred
