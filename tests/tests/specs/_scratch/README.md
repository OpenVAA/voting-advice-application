# Scratch specs

This directory holds throwaway, tightly scoped E2E specs that are kept out of the canonical suite. Under the operator's E2E policy, a new feature's tests join the canonical suite only at milestone close; until then a plan proves its feature with a scratch spec here, run on its own.

A scratch spec:

- runs in an opt-in project of its own, which the Playwright config collects only under its environment variable and refuses in a run that does not name its projects;
- has no row in `tests/README.md`'s inventory and no entry in `restack/E2E-EXPECTED.json`, so the default run's project list and test count are unchanged;
- adds no fixture or helper of its own outside its spec file.

Each spec here joins the canonical suite at its milestone's close: it is renamed out of `_scratch`, gets its inventory row and its `E2E-EXPECTED.json` decision, and its project joins the default run or stays an opt-in one.

## The specs

None at present.

| Spec | Project | What it proves |
| ---- | ------- | -------------- |

Run a scratch spec with the wrapper and the environment variable its project is collected under, naming its project:

```bash
<VARIABLE>=1 tests/scripts/e2e-run.sh \
  --run-dir tests/e2e-runs/<new run name> --no-db-reset --no-watch \
  --project <project>
```

A spec that needs the frontend in host mode is run with `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1` (and `PLAYWRIGHT_EDGE_HOST_MODE=1` when it needs the Edge Functions in host mode too); see _The frontend in host mode_ in [`tests/README.md`](../../../README.md). Port 5173 must be free:

```bash
FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 tests/scripts/e2e-run.sh \
  --run-dir tests/e2e-runs/<new run name> --no-db-reset --no-watch \
  --project <project>
```
