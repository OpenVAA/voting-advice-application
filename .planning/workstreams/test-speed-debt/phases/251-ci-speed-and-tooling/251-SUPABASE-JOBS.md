# Phase 251: the Supabase-hosting jobs of main.yaml

**Read on:** 2026-12-13, main.yaml at `2e4f4100c` (topology unchanged since `66f1b2647`)
**Times:** CI run 48626024304 of 2026-12-10 (250-RESEARCH § Q5)

## Per-job verdicts

| Job | Stack state it needs | What it writes | Filter | 2026-12-10 | Verdict |
| --- | --- | --- | --- | --- | --- |
| `e2e-tests` | fresh stack, seeded by the suite's own project | the suite's project and its users; the wrapper restarts the edge runtime with the identity provider's test environment | none | 2476 s | **Separate.** It is the critical path, it needs a fresh stack, and the wrapper owns its edge runtime and dev server. Anything folded into it lengthens the critical path. |
| `e2e-visual` | fresh stack, seeded | the visual project's data | none | 319 s | **Separate.** `PLAYWRIGHT_VISUAL` must hold for the whole run and its baselines depend on the seeded data. Merging it into `e2e-tests` would add about 5 min serially to the critical path. |
| `dev-seed-integration` | fresh stack with the default project and `functions/.env` | about 327 `seed_` candidates of the `default` template, portraits, and the data writer integration's rows | none | 182 s | **Separate.** Its writes would contaminate any later reader on the same stack, as the job's own comment states, and running it last would still need its own edge-runtime environment (`PUBLIC_PROJECT_ID` at start). |
| `sql-lint` | after its three isolated-instance checks, the shared stack as `supabase start` leaves it (migrations + seed.sql) | nothing on the shared stack (see below) | none | 194 s | **Host.** Read-only on the shared stack, already has Node, the install and the CLI, and carries no paths-filter. |
| `supabase-types-drift` | any stack with the migrations applied | only `packages/supabase-types/src/database.ts` in the working tree | none (load-bearing) | 137 s | **Consolidate into `sql-lint`.** Reads the schema; the merged job keeps no filter, so the gate's reach is unchanged. |
| `supabase-tests` | freshly seeded stack for check-seed; any stack for pgTAP | pgTAP: committed helper functions and rows (files with `COMMIT`); check-seed: nothing | `dorny/paths-filter` on `apps/supabase/**`, `packages/supabase-types/**`, `infra/scripts/check-seed.sql` | 134 s | **Consolidate into `sql-lint`, pgTAP last.** check-seed reads and runs first on the fresh seed. pgTAP is the only writer, so it runs after every reader. Dropping the filter makes pgTAP run on every change: it widens a gate and narrows none. |

## Read-only evidence

- `yarn db:lint:sql` is `yarn workspace @openvaa/supabase lint:all`, and `apps/supabase/package.json` has
  `"lint:all": "yarn lint:sql && yarn lint:schema"`, `"lint:sql": "supabase db lint --schema public --fail-on warning"`,
  `"lint:schema": "node scripts/lint-schema.mjs"`.
- `apps/supabase/scripts/lint-schema.mjs` reaches the database only through `execSync(\`psql ${DB_URL} --tuples-only
  --no-align --field-separator='|'\`` (line 279) and `psql ${DB_URL} -c "SELECT 1"` (line 296). Every query it builds
  is a `SELECT` (lines 107, 123, 173-197); it holds no `INSERT`, `UPDATE`, `DELETE`, `CREATE`, `DROP`, `ALTER` or
  `TRUNCATE` statement.
- `yarn db:types` is `yarn workspace @openvaa/supabase-types generate`:
  `"generate": "supabase gen types typescript --workdir ../../apps/supabase > src/database.ts && prettier --write src/database.ts"`.
  It reads the catalog and writes one file in the working tree.
- `infra/scripts/check-seed.sql` is one `DO $check$` block that reads `auth.users` and `public.storage_config` into a
  `findings` array and raises; it holds no `INSERT`, `UPDATE` or `DELETE`.
- pgTAP writers: `grep -rlE '\bCOMMIT\b' apps/supabase/supabase/tests/database` names 04-admin-crud, 15-visibility-flags,
  25-matrix-conformance, 28-storage-table-parity, 31-storage-cleanup and 41-entity-color; 00-helpers commits its
  helper functions ("Function definitions are COMMITted (persisted for other test files to use)").

## Order on the one stack

start, check-seed, `yarn db:types` and its diff, `yarn db:lint:sql`, pgTAP, stop.

The types are regenerated before the lint, not after it as the plan sketched: `supabase db lint` enables the
`plpgsql_check` extension to run, and the regeneration should see the schema exactly as the migrations leave it, not
whatever a linter may leave in the catalog. Both read; the order costs nothing. The seed check, the drift steps and
pgTAP carry `if: ${{ !cancelled() }}`, so one failure does not hide the others.

## Required status checks

```
GET repos/OpenVAA/voting-advice-application/branches/main/protection/required_status_checks
HTTP/1.1 200 OK
{"strict":true,"contexts":[],"checks":[]}

GET repos/OpenVAA/voting-advice-application/rules/branches/main
HTTP/1.1 200 OK
[{"type":"copilot_code_review", ... "ruleset_id":8477541}]
```

Branch protection on `main` lists no required status check, and the one active ruleset rule on `main` is a Copilot code
review, which names no check. Removing the `supabase-tests` and `supabase-types-drift` jobs therefore blocks no merge
and needs no hosted-setting change.

Decision: CONSOLIDATE

`supabase-tests` and `supabase-types-drift` fold into `sql-lint`. `e2e-tests`, `e2e-visual` and `dev-seed-integration`
stay separate. Runner time saved, from the 2026-12-10 timings: two jobs' setup (checkout, CLI, and for the drift job
Node and the install) and two `supabase start` runs of about 90 s each, roughly 3-4 runner minutes a run; wall time is
unchanged, because `e2e-tests` is the critical path. The merged job's slowest time is an estimate (194 + ~60 + ~40 s)
until a CI run measures it.
