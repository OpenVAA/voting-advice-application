---
phase: 271-downstream-contract-and-seams
plan: 09
subsystem: tests, downstream fixture
tags: [downstream, fixture, seam-03]
requires:
  - the contract page and guard (271-08)
  - the scanner, plugin, dispatcher, nav, selection, messages and assets seams (271-01..07)
provides:
  - "tests/downstream-fixture/instance/: an overlay that uses every seam, including admin/lib/ composition"
  - "tests/downstream-fixture/tsconfig.json: svelte-check over the fixture with $extension and $extension-server as paths"
  - "apps/frontend/scripts/extension/fixture.test.ts (8 cases)"
affects: [271-10, 271-12]
tech-stack:
  added: []
  patterns:
    - "a client import closure walked from the page components and the project selection, refusing any server-only overlay module or $extension-server reached"
key-files:
  created:
    - tests/downstream-fixture/README.md
    - tests/downstream-fixture/tsconfig.json
    - tests/downstream-fixture/instance/admin/nav.json
    - tests/downstream-fixture/instance/admin/ProjectSelection.svelte
    - tests/downstream-fixture/instance/admin/lib/ProjectsTable.svelte
    - tests/downstream-fixture/instance/admin/lib/queue.server.ts
    - tests/downstream-fixture/instance/admin/pages/overview/Page.svelte
    - tests/downstream-fixture/instance/admin/pages/overview/page.server.ts
    - tests/downstream-fixture/instance/messages/{da,en,et,fi,fr,lb,sv}.json
    - tests/downstream-fixture/instance/static/ext/fixture-mark.svg
    - apps/frontend/scripts/extension/fixture.test.ts
  modified:
    - apps/frontend/tsconfig.json
decisions:
  - "The fixture tsconfig extends apps/frontend/tsconfig.json (whose second base is the generated $app/tsconfig), turns composite off and points typeRoots at apps/frontend/node_modules so `$app/types` resolves from tests/"
  - "Messages spelled three ways: nested (en, da, et), dotted (fi, lb), under an `ext.fixture` key (sv, fr)"
  - "Page.svelte declares its data type itself instead of importing it from page.server.ts, so no component imports a server-only path even for types"
  - "page.server.ts's two imports of ../../lib/queue.server carry an inline eslint-disable of no-restricted-imports with a reason: the shared config's deep-relative rule (`^(../){2,}lib`) reads admin/lib/ as the frontend's src/lib/"
metrics:
  completed: 2026-12-18
  tasks: 2
  files: 18
---

# Phase 271 Plan 09: The downstream fixture Summary

**Status: Pending operator review.**

`tests/downstream-fixture/instance/` is a minimal downstream overlay that follows the contract page and uses every seam once:

- **Page `overview`** (`pages/overview/Page.svelte` + `page.server.ts`). The load calls `createAdminWriter(...).listMyProjects()` (ACC-01) and, through the shared helper `lib/queue.server.ts`, `listPendingTasksAcross({ page: 1 })` (ACC-04), both via `$extension-server`. It returns the projects (id, name, status) and the queue's total and first five rows (project id and name, kind). Each half is `{ type: 'failure' }` when it fails, and the component then shows an error `StatusBanner`. There is one named action, `ping`, which answers `{ pong: true }`. Its form uses `use:enhance` and `$extension`'s `Button`, and the answer is shown in a success `StatusBanner`.
- **Shared modules:** `lib/ProjectsTable.svelte` is a labelled `AdminTable` (name as the row header, plus a localised status) with an `EmptyState`. `lib/queue.server.ts` exports `FIXTURE_SERVER_MARKER = 'fixture-server-only-6f1c2a'` and returns it in its result.
- **`nav.json`:** `[{ "page": "overview", "label": "ext.fixture.nav", "icon": "list" }]`.
- **`ProjectSelection.svelte`:** a labelled list of `hrefFor` links, each with `data-sveltekit-reload`. The current project has `aria-current="true"`, and an archived project is marked.
- **`ext.fixture`:** 30 keys in each of the seven locales, the same keys and placeholders (`{total}`) everywhere, and no overrides.
- **`static/ext/fixture-mark.svg`:** shown with alt text in the page's ingress.
- **No `staticSettings.json`.**

Test ids for 271-10: `fixture-overview`, `fixture-projects-table`, `fixture-project-row`, `fixture-project-name` (`data-project-id`), `fixture-project-status` (`data-status`), `fixture-queue-total` (`data-total`), `fixture-queue-table`, `fixture-queue-row`, `fixture-queue-project` (`data-project-id`), `fixture-queue-kind` (`data-kind`), `fixture-ping-submit`, `fixture-ping-answer`, `fixture-failure`, `fixture-mark`, `fixture-project-selection` and `fixture-project-link` (`data-project-id`).

## Tasks

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | The fixture overlay and its acceptance test | `e50e69c6f` | the fixture (17 files), `fixture.test.ts`, `apps/frontend/tsconfig.json` |
| 2 | The client import closure check (and the build, recorded) | `75da6ab46` | `fixture.test.ts` |

## Red first

- `fixture.test.ts` before the fixture existed: 6/6 red (`ENOENT … tests/downstream-fixture/instance`). After Task 1 it was 6/6 green, and 8/8 after Task 2.
- Task 2's control (a component → `lib/format.ts` → `./secret.server`) was red at first because the resolver treated `.server` as the file's extension and never classified `./secret.server`. That was fixed in the same commit: a specifier resolves to the file itself when that is a file, and otherwise to the path plus `.ts`.
- A planted `import { FIXTURE_SERVER_MARKER } from './queue.server'` in `ProjectsTable.svelte` turned two cases red (the direct check and the closure). It was reverted from a byte copy.
- svelte-check controls: `t('nope.key')` in `Page.svelte` and `outcome.page.totl` in `queue.server.ts` each gave one error. Both were reverted.

## The fixture build (Task 2)

- `OPENVAA_INSTANCE_DIR="$PWD/tests/downstream-fixture/instance" yarn workspace @openvaa/frontend build`: exit 0, 17 s.
- `grep -rl fixture-server-only-6f1c2a build/client`: nothing. In `build/server` the marker is found in `build/server/chunks/admin-extension-server.js` (and `.svelte-kit/output/server/chunks/admin-extension-server.js`).
- `grep -rlE "ext\.fixture|Fixture overview|Testiaineiston yleiskatsaus" build/client`: 3 files (`nodes/8…js`, `nodes/37…js`, `chunks/D1laSNwH.js`). `build/client/ext/fixture-mark.svg` was emitted, with `.br` and `.gz`.
- **Restore:** `rm -rf apps/frontend/build apps/frontend/.svelte-kit/output`, then the build without the variable: exit 0, 17 s. The client then holds 0 `ext.fixture` files, the build holds 0 marker files, and there is no `build/client/ext`. `src/lib/paraglide` holds no `ext.fixture`. The stale, gitignored `apps/frontend/.instance/` was left over from the fixture build (its `project.inlang` and `ext.fixture.json` catalogue files, and a `static-<hash>` copy holding `ext/`). The normal build does not read it, but it was removed. 271-12 should do the same after its repeat.
- Step 4: the closure check is the fast automated stand-in for the client half of the grep. The marker grep itself needs a full build, so 271-12 repeats steps 1–3 as a gate.

## Gates

- `cd apps/frontend && yarn vitest run scripts/extension`: 57/57 (49 scanner + 8 fixture).
- `cd apps/frontend && npx svelte-check --tsconfig ../../tests/downstream-fixture/tsconfig.json`: `2885 FILES 0 ERRORS 0 WARNINGS`.
- `yarn lint:check` (with the files staged, since several guards read tracked files only): green, including `eslint tests` over the fixture's `.ts` files, `yarn typecheck` (frontend svelte-check) and `downstream_contract: 253 surface line(s) match`. No public module changed, so the contract block is unchanged.
- `yarn format:check`: green, `.svelte` files included.
- `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit`: 27/27 tasks, after each task.
- `yarn build` (frontend): the two direct builds above.
- `git ls-files instance`: only `instance/README.md`.
- E2E: none in this plan (ruling 2026-12-17, and the operator's policy of 2026-12-18). 271-10 runs the fixture's scratch project.

## Deviations from Plan

**1. [Rule 3] `apps/frontend/tsconfig.json` lists `scripts/extension/fixture.test.ts`** in `files`, beside the scanner test, so the frontend typecheck covers it. This file is outside `files_modified`.

**2. [Rule 3] The fixture tsconfig.** It does not extend the generated SvelteKit configuration directly. It extends `apps/frontend/tsconfig.json`, which extends that configuration as `$app/tsconfig`, as 271-08 recorded. It also needs four overrides:
- `composite: false` and `declarationMap: false`, because the shared base is composite and a composite project must list every file the public modules pull in, which gave 2214 errors;
- `typeRoots` pointing at `apps/frontend/node_modules`, because `$app/types` lives there and is not found from `tests/`;
- `paths` for the two public modules (271-02 hand-over 8).

**3. [Rule 3] Two inline lint exemptions in `page.server.ts`.** `eslint tests` lints the fixture's `.ts` files, and the shared config's deep-relative rule (`^(\.\./){2,}lib(/|$)`) refuses `../../lib/queue.server`. The rule exists to push code toward `#lib`, but an overlay module has no `#lib` and the root `instance/` of a downstream is not linted by this rule at all. Nothing upstream was adjusted. Each import has a `// reason:` line and an `eslint-disable-next-line`. `.svelte` files are not linted by `eslint tests`: they are covered by svelte-check and prettier.

**4. Spellings.** The plan asks for nested and dotted spellings. The fixture also uses the third spelling, an `ext.fixture` key with nested messages (sv, fr), which the contract page lists.

## Known Stubs

None.

## Threat Flags

None. T-271-16 was checked by the marker greps and the closure test. T-271-17 was checked by the import allowlist case. T-271-18 was checked by the restore greps and the `.instance/` clean-up.

## Hand-over to 271-10

- Serve the fixture with `OPENVAA_INSTANCE_DIR=<repo>/tests/downstream-fixture/instance`. The page is `/admin/ext/overview`, and its nav entry is `a[data-testid="nav-menu-item"]` with the text `Fixture overview` (en). The Finnish heading is `Testiaineiston yleiskatsaus`.
- The queue table shows at most 5 rows of the first page, in queue order, and `data-total` is the page's `total`.
- The selection's current link has `aria-current="true"`. With the suite in single mode, only the pinned project is offered.

## Self-Check: PASSED

- FOUND: every file under `tests/downstream-fixture/` listed above, and `apps/frontend/scripts/extension/fixture.test.ts`
- FOUND: commits `e50e69c6f`, `75da6ab46`
