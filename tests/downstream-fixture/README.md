# The downstream fixture

`instance/` here is a minimal downstream overlay: a stand-in for the `instance/` directory a downstream repository adds on top of this one. It follows the [downstream contract](<../../apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md>) and uses each of its file seams at least once:

| Seam                                                                 | File                                                          |
| -------------------------------------------------------------------- | ------------------------------------------------------------- |
| An Admin page with a load and a named action                         | `instance/admin/pages/overview/Page.svelte`, `page.server.ts` |
| A shared component                                                   | `instance/admin/lib/ProjectsTable.svelte`                     |
| A shared server helper                                               | `instance/admin/lib/queue.server.ts`                          |
| A navigation entry                                                   | `instance/admin/nav.json`                                     |
| The project selection                                                | `instance/admin/ProjectSelection.svelte`                      |
| An API endpoint, served at `/api/ext/preview`                        | `instance/api/preview/server.ts`                              |
| A server of tools for connected programs, served at `/api/ext/tools` | `instance/api/tools/server.ts`                                |
| A module the endpoints share                                         | `instance/api/lib/answers.ts`                                 |
| A message namespace, `ext.fixture`, in every locale                  | `instance/messages/<locale>.json`                             |
| A static asset, served at `/ext/fixture-mark.svg`                    | `instance/static/ext/fixture-mark.svg`                        |

The page reads the caller's projects (`listCallerProjects`) and, through the shared helper, the first page of the pending tasks across them (`listPendingTasksAcross` of the admin writer), both from `$extension-server`. The endpoint `preview` says what an import of a project file would do, as the user of the request's bearer token. The endpoint `tools` serves one tool that only reads, a group of a project's settings, over the Model Context Protocol. The fixture's files import only `$extension`, `$extension-server`, the allowed framework modules and each other; those under `instance/api/` may also import the packages allowed to endpoints, `@modelcontextprotocol/server` and `zod`, which `tools` uses. The message files spell their keys three ways, nested (`en`, `da`, `et`), dotted (`fi`, `lb`) and under an `ext.fixture` key (`sv`, `fr`), because a downstream may write them in any of them. There is no `staticSettings.json`: the settings overlay is read only from the repository's own `instance/`. The contract's one seam that is not a file, the `ext` member of a project's stored settings, is not used here.

This is test data. Nothing here is served unless the overlay variable names it.

## Checks

```bash
# The scanner, the message validator and the import rule accept the fixture, and its tools answer a program
(cd apps/frontend && yarn vitest run scripts/extension/fixture)

# Type check the fixture against the two public modules
(cd apps/frontend && npx svelte-check --tsconfig ../../tests/downstream-fixture/tsconfig.json)

# Build the frontend with the fixture as its overlay (directly, not through Turborepo)
OPENVAA_INSTANCE_DIR="$PWD/tests/downstream-fixture/instance" yarn workspace @openvaa/frontend build
```

After a build with the fixture, rebuild without the variable before using the build output for anything else.

To serve it, start the dev server with `OPENVAA_INSTANCE_DIR` naming `tests/downstream-fixture/instance`; the page is then at `/admin/ext/overview`. The E2E wrapper does this for the fixture's own opt-in project `downstream-fixture` (`tests/tests/specs/admin/downstream-fixture.spec.ts`); see its row among the opt-in projects of the inventory in `tests/README.md`.
