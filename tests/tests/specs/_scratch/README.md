# Scratch specs

This directory holds throwaway, tightly scoped E2E specs that are kept out of the canonical suite. Under the operator's E2E policy, a new feature's tests join the canonical suite only at milestone close; until then a plan proves its feature with a scratch spec here, run on its own.

A scratch spec:

- runs in an opt-in project of its own, which the Playwright config collects only under its environment variable and refuses in a run that does not name its projects;
- has no row in `tests/README.md`'s inventory and no entry in `restack/E2E-EXPECTED.json`, so the default run's project list and test count are unchanged;
- adds no fixture or helper of its own outside its spec file.

Each spec here joins the canonical suite at milestone close (Phase 274): it is renamed out of `_scratch`, gets its inventory row and its `E2E-EXPECTED.json` decision, and its project joins the default run or stays an opt-in one.

## The specs

| Spec                                 | Project                      | What it proves                                                                                                                                                                                                                                                |
| ------------------------------------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `downstream-fixture.scratch.spec.ts` | `scratch-downstream-fixture` | The downstream fixture (`tests/downstream-fixture/instance/`) served as the app's overlay: its Admin page, navigation entry, messages, project selection, named action and asset, and its reads of the caller's projects and of the pending tasks across them |

Run it with the wrapper, which then starts the dev server with the fixture as its overlay and records `instance=fixture` in `env-posture.txt`:

```bash
PLAYWRIGHT_DOWNSTREAM_FIXTURE=1 tests/scripts/e2e-run.sh \
  --run-dir tests/e2e-runs/<new run name> --no-db-reset --no-watch \
  --project scratch-downstream-fixture
```
