# Scratch specs

This directory holds throwaway, tightly scoped E2E specs that are kept out of the canonical suite. Under the operator's E2E policy, a new feature's tests join the canonical suite only at milestone close; until then a plan proves its feature with a scratch spec here, run on its own.

A scratch spec:

- runs in an opt-in project of its own, which the Playwright config collects only under its environment variable and refuses in a run that does not name its projects;
- has no row in `tests/README.md`'s inventory and no entry in `restack/E2E-EXPECTED.json`, so the default run's project list and test count are unchanged;
- adds no fixture or helper of its own outside its spec file.

Each spec here joins the canonical suite at milestone close (Phase 274): it is renamed out of `_scratch`, gets its inventory row and its `E2E-EXPECTED.json` decision, and its project joins the default run or stays an opt-in one.

## The specs

| Spec                                    | Project                         | What it proves                                                                                                                                                                                                                                                                                         |
| --------------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `downstream-fixture.scratch.spec.ts`    | `scratch-downstream-fixture`    | The downstream fixture (`tests/downstream-fixture/instance/`) served as the app's overlay: its Admin page, navigation entry, messages, project selection, named action and asset, and its reads of the caller's projects and of the pending tasks across them                                          |
| `central-bank-id.scratch.spec.ts`       | `scratch-central-bank-id`       | The frontend served in host mode: the suite project on its tenant host `e2e.localhost`, the central host `admin.localhost` serving the Admin App and no voter page, bare `localhost` serving nothing, the flow cookie kept on the tenant host; and the bank-ID round trip through the central callback |
| `central-recovery.scratch.spec.ts`      | `scratch-central-recovery`      | The Admin App's recovery asked from the central host, which names no project                                                                                                                                                                                                                           |
| `two-project-isolation.scratch.spec.ts` | `scratch-two-project-isolation` | Two projects of the spec's own on two tenant hosts of one host-mode frontend, under concurrent requests: data, settings, translation overrides, default locale, locale subset, Admin App gates and support tickets never cross                                                                         |

Run it with the wrapper, which then starts the dev server with the fixture as its overlay and records `instance=fixture` in `env-posture.txt`:

```bash
PLAYWRIGHT_DOWNSTREAM_FIXTURE=1 tests/scripts/e2e-run.sh \
  --run-dir tests/e2e-runs/<new run name> --no-db-reset --no-watch \
  --project scratch-downstream-fixture
```

Run the three host-mode specs with the wrapper, which then serves the frontend in host mode on `*.localhost:5173`, maps `e2e.localhost` to the suite project for the run and records `frontend_mode=host` in `env-posture.txt`. Port 5173 must be free:

```bash
FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 tests/scripts/e2e-run.sh \
  --run-dir tests/e2e-runs/<new run name> --no-db-reset --no-watch \
  --project scratch-central-bank-id

FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh \
  --run-dir tests/e2e-runs/<new run name> --no-db-reset --no-watch \
  --project scratch-central-recovery
```

The two-project spec creates its two projects (`…273a01` on `e2e-273-a.localhost`, `…273b01` on `e2e-273-b.localhost`) in its own hooks and removes them, and files support tickets into them, so clear their support windows before each run:

```bash
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 \
  -f tests/scripts/fixtures/support-throttle-clear.psql

FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh \
  --run-dir tests/e2e-runs/<new run name> --no-db-reset --no-watch \
  --project scratch-two-project-isolation
```
