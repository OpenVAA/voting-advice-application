---
phase: 271-downstream-contract-and-seams
plan: 12
subsystem: phase close
tags: [downstream, seams, close, seam-01, seam-02, seam-03]
requires: [271-01, 271-02, 271-03, 271-04, 271-05, 271-06, 271-07, 271-08, 271-09, 271-10, 271-11]
provides:
  - "Phase 271 closed on green scoped runs; SEAM-01..03 complete"
affects: [272, 273, 274]
key-files:
  created:
    - scripts/turbo.json
    - scripts/tests/repoGatesTurboDependencies.test.ts
  modified:
    - apps/supabase/scripts/edgeFunctionPins.test.ts
    - CLAUDE.md
decisions:
  - "Phase start re-derived after the 2026-12-20 rebase: b0588d202, the parent of the rebased planning commit a5f8bd17c (70e97aeac is no longer an ancestor)"
  - "apps/supabase changed since the phase start only by the reconcile commit f4a815e3b (v2.22's migrations renumbered 00040-00047 to 00038-00045); no phase-271 commit touches it"
  - "A fourth scoped run, admin-account-flows, added for the protected +layout.ts change of cfef49d0f, as the handoff asked; admin-access was not run (its closure is 1025 tests)"
  - "Titles compared with --list on the tip, not with 270.1-full-4: the reference run directories are gitignored and stayed in the previous container"
metrics:
  completed: 2026-12-20
---

# Phase 271 Plan 12: Phase close

Phase 271 is closed on the tip `a88ddaa02` (records commit on top), by gates, the fixture build and four green scoped runs. No full run was made (operator E2E policy, 2026-12-18): the last full run is still `tests/e2e-runs/270.1-full-4`, 1199/1199.

## Baseline and numbers

- Phase start `b0588d202` (re-derived; see decisions). `git merge-base --is-ancestor b0588d202 HEAD` holds.
- `git diff --name-only b0588d202..07082bfdc -- apps/supabase` is empty; from `b0588d202..HEAD` the only commit touching `apps/supabase` is the reconcile `f4a815e3b` (renumbering) and this plan's test fix `96ef43754` (a unit test, no migration, pgTAP file or Edge Function).
- `git ls-files instance` is `instance/README.md` only; no path the downstream allowlist reserves is tracked.
- Sibling branches (fetched 2026-12-20): `feat/admin-content-editing` tops at migration `00037`, pgTAP `84`; `feat/voter-production-readiness` at `00035`, pgTAP `79`. Neither adds a top-level `ext` settings member or an `ext.` namespace since 271-06. No clash: this phase adds no migration.

## Gates on the tip

| Gate | Result |
|------|--------|
| `yarn build` | 14/14 |
| `yarn test:unit` (`TURBO_FORCE=true`) | 27/27 tasks, no failure (after the two fixes below) |
| `yarn lint:check` (contract guard included) | green |
| `yarn format:check` | green |
| `yarn typecheck`, frontend typecheck, `yarn typecheck:tests` | green |
| `yarn workspace @openvaa/docs build` | green |
| `yarn assert:unit-coverage` | 0 violations |

### Two test defects found by the gates, fixed at the root

1. **`96ef43754` test(supabase): read the Edge Function pins once, under a setup timeout.** The first `yarn test:unit` timed out in `apps/supabase/scripts/edgeFunctionPins.test.ts` ("pin supabase-js in every function", 5000 ms). The case ran `deno info` for each of the six functions inside vitest's per-test limit; alone it takes about 0.6 s, 2.4 s under twelve busy-loop processes, and over 5 s in the parallel turbo run. A cold `DENO_DIR` was ruled out (1.6 s). The read now runs once in `beforeAll` with a 60 s limit; the three cases only assert (2-3 ms each).
2. **`a88ddaa02` fix(repo-gates): run the guard tests after the package builds.** A forced re-run then failed `scripts/tests/extensionContractGate.test.ts` (this phase's guard) with "Could not find a declaration file for module '@openvaa/data'": `@openvaa/repo-gates` depends on no `@openvaa/*` package, so on a build-cache miss turbo ran its `test:unit` beside their builds while the guard type-checked frontend modules against a half-written `dist/`. `scripts/turbo.json` now orders `test:unit` after the build of the nine built workspace packages the frontend depends on (seen in `turbo --dry=json`), and `scripts/tests/repoGatesTurboDependencies.test.ts` holds the list to the frontend's manifest (seen red with `@openvaa/data#build` removed).

## The fixture build (271-09 Task 2 steps 1-3)

- `OPENVAA_INSTANCE_DIR="$PWD/tests/downstream-fixture/instance" yarn workspace @openvaa/frontend build`: exit 0. Server-only marker `fixture-server-only-6f1c2a`: 0 files in `build/client`, 2 in `build/server`. `ext.fixture` strings in 3 client files; `build/client/ext/fixture-mark.svg` (with `.br`, `.gz`).
- Restore: `rm -rf apps/frontend/build apps/frontend/.svelte-kit/output apps/frontend/.instance`, normal build exit 0; afterwards 0 `ext.fixture` client files, 0 marker files, no `build/client/ext`, 0 `ext.fixture` in `src/lib/paraglide`; `git status` clean.

## Expected counts (fixed before the runs)

- `npx playwright test --list --grep-invert @probe`: **1199**, every project equal to `restack/E2E-EXPECTED.json`, no `scratch-` project. The merge's ten-page admin-a11y-scan description did not change its count (22). `E2E-EXPECTED.json` unchanged.
- `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1 … --list --project scratch-downstream-fixture`: 9 + `data-setup-base` + `data-teardown-base` = 11.
- `admin-a11y-scan`: 22 + 2 = 24. `admin-account-flows`: 25 + 2 = 27. `analytics-consent-free` (standalone): 5 + 2 = 7.

## Scoped closing runs

| Run directory | Project | Result | Instance | Void |
|---|---|---|---|---|
| `271-close-downstream-2` | `scratch-downstream-fixture` | 11/11, exit 0 | fixture | no |
| `271-close-admin-a11y-2` | `admin-a11y-scan` | 24/24, exit 0 | repo | no |
| `271-close-admin-account-flows-2` | `admin-account-flows` | 27/27, exit 0 | repo | no |
| `271-close-consent-free-2` | `analytics-consent-free` | 7/7, exit 0 | repo | no |

Each: 0 unexpected, 0 flaky, 0 skipped, none did not run; titles equal to `--list` on the same tip for the same project. `edge-host-mode` was not run (no Edge Function, mailer or Edge configuration changed in the phase); no other project was run; no full run (Phase 274 makes it).

**The first batch is not evidence.** `271-close-downstream` (green), `271-close-admin-a11y` (2 failed: the axe scans of `admin-support`, `admin-support-total` never shown) and a stopped `271-close-admin-account-flows` ran against a stale local database: the container's Supabase volume held migrations up to `00041` from before the renumbering, so `admin_support_tickets` and `project_locale_settings` were missing (PostgREST `PGRST202` in the dev server log). `yarn db:reset` brought it to `00045` (45 rows, both functions present); every run was then repeated under `-2`. Kept as recorded; the lesson for the cloud setup is that `--no-db-reset` after a migration renumbering needs one `yarn db:reset` first.

## Operator round as applied

Q1-Q19 all at ★ (`271-01-SUMMARY.md` § Answers applied), Q19 answered at ★ by the orchestrator on 2026-12-18 (pages may compose shared modules under `instance/admin/lib/**`). Assumptions as found: A1, A2, A3, A5, A6 held; **A4 false** (SvelteKit never treats a module outside the app root as server-only, so the plugin refuses every server-only overlay module in the client build).

## Hand-overs

- **To 274:** the throwaway `tests/tests/specs/_scratch/downstream-fixture.scratch.spec.ts` (project `scratch-downstream-fixture`) joins the canonical suite at milestone close: moved out of `_scratch/`, its `tests/README.md` inventory row, its `E2E-EXPECTED.json` decision, its address prefix into `INVITATION_ADDRESS_PREFIXES`; the contract page's worked-example run command names `scratch-downstream-fixture` and must follow the rename. 271's canonical delta is 0.
- **To 272/273:** the dispatcher and the central-host landing keep sub-paths (a central-host deep link lands where it pointed) and prefer a non-archived project.
- **To 273:** a two-project host-mode check of `projectChoices` (each project's admin sees only their own projects) belongs in its spec.
- **To the operator:** the CLAUDE.md text of 271-11 was applied by the orchestrator (`aee7de343`; the only wording change is "Vite aliases" for the plan's "SvelteKit aliases", which matches `apps/frontend/vite.extensionAliases.ts`). `deploy-nuortenvaalikone` needs no change and may adopt any seam by adding `instance/` files after its next sync.
- **To downstream:** the contract page, `apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md`, is the reference.

## Pending operator review

### From the 2026-12-20 move onto akita-ship-wip (merge judgement calls)

- Support is in `ADMIN_FEATURE_PAGES`, so it shows on the Admin home as well as in the nav.
- Argument condensation offers the project's own locales.
- `bodySizeHandle` exemptions are keyed by the `[[project=uuid]]` route ids.
- `rpcRefusalOf` calls pass `['forbidden', 'invalid']`.
- `ImportRow` names a row from any locale's text.

### From this plan

- The two test fixes above (`96ef43754`, `a88ddaa02`) touch files outside the phase's plan list; both are test/build-order only.
- admin-account-flows added as a fourth scoped run; titles compared with `--list` instead of `270.1-full-4`.

### Executor choices recorded in 271-01..11 (each reversible)

### 271-01
- instanceDir also refuses OPENVAA_INSTANCE_DIR naming the repository root itself (an overlay at the root would read admin/, messages/ and static/ from the root), with its own message
- Naming the default directory explicitly (OPENVAA_INSTANCE_DIR=instance) is the default: its staticSettings.json is accepted
- Overlay error labels are the overlay's path relative to the repository root (instance/messages/... by default, tests/downstream-fixture/instance/messages/... for the fixture)
### 271-02
- The aliases are Vite resolve.alias entries, not kit.config.js alias: SvelteKit 3.4.0 deprecates config.alias (warning config_option_deprecated_alias on every dev, build and svelte-check run; slated for removal), and subpath imports resolve only inside apps/frontend (the plan's written fallback, applied for this reason)
- Each alias matches its name exactly (regex ^...$): $extension/<path> resolves nothing, and neither alias shadows the other
- extensionContract.js also defines PUBLIC_MODULE_FILES (the two modules' paths), read by the aliases and available to the guard
- $extension-server exports AdminWriter (the writer type), PendingTasksAcrossOutcome and PendingTasksAcrossQuery beside the planned names; they are re-exported from #lib/api/adminWriter.ts, because the adapter module itself is a restricted import
- $extension exports each kit component's *Props type plus AdminColumn (to type table columns) and IconName; supporting types otherwise stay reachable through the *Props types
- Scanner errors name absolute paths (the scanner knows only the overlay directory)
### 271-03
- iconNames: the plugin imports ICONS from src/lib/components/icon/icons.ts through the config loader (the file has no imports), so the plugin's signature stays { repoRoot, appCssPath } plus an optional env
- The scan runs in the config hook (not configResolved/buildStart), because server.fs.allow must be returned from config; a malformed overlay still fails at configuration load
- The overlay's admin/ is added to server.fs.allow only when it exists (hand-over 1 of 271-02)
- The resolveId refusal resolves only imports whose importer is inside admin/ or whose relative/absolute target is; every other route is caught by the load refusal, so ordinary client resolution is not doubled
### 271-04
- DEFAULT_PARAMS gives AdminAppExtension extRest: '', so buildRoute({ route: 'AdminAppExtension', extPage }) resolves; AdminNav passes extRest: '' explicitly as well, because buildRoute carries every current route param and would otherwise copy the current page's rest of path into each entry's href
- The project selection is drawn in its own div above the signed-in NavGroup, not inside it: NavGroup's children sit in a role=list container, where a non-listitem child is an axe violation
- hrefFor decides host vs single on the client from page.params.project (the URL names the project only on the central host); the server's projectResolution is not exposed to the client
- projectChoices: every served project only when projectResolution().mode is 'host'; any other mode (single, or an unusable configuration that cannot start) offers the request's project alone (fails closed)
- An unknown page answers error(404, t('error.404')), as the other Admin pages do; the admin-literals guard refuses a literal message
- An action the current page lacks answers fail(404, { type: 'error', error: 'Not found' }), the admin actions' refusal shape
### 271-05
- readInstanceMessages returns { overrides, extensions }; validateInstanceMessages keeps its signature and returns the overrides, so existing callers and tests are unchanged
- The default locale a namespace must be in is the static default (defaultLocaleCode(staticSettings.supportedLocales)), passed to both instanceInlangProject and the plugin; the frontend project's baseLocale when omitted
- Generated namespace files nest every key fully below the namespace and sort keys, so nested, namespace-dotted and fully dotted spellings write byte-equal files
- Leaf/prefix and double-spelling refusals apply to ext. keys only; overrides keep today's rules
- An ext. key that is a key of the frontend catalogue is refused (shadowing), on top of the upstream reservation test
- Placeholder sets are compared across locales for ext. messages; HTML tags are not (the downstream's own text, T-271-10 accepted)
- AdminNav imports $extension's t as translateExtension for downstream labels; upstream items keep the context's t
### 271-06
- ext is z.record(z.string(), z.json()).optional(): arrays, null and scalars fail at the path ext, and partial preserve drops ext alone
- JsonValue is a new exported type in dynamicSettings.type.ts; the package had no JSON value type
- The write route is stated in DynamicSettings.ext's TSDoc. Under RLS, read settings and updated_at; replace only ext; update filtered on the updated_at read; zero rows means re-read and retry. The schema's TSDoc points to it
- No provider code change: _getAppSettings already spreads the parsed stored value. The closed-project path (get_public_app_settings) answers its fixed values only, so ext is not answered there
### 271-07
- The kept rest and search are validated together as `admin/<rest><search>` with safeRedirectTarget, so the first segment is never empty and one rule covers `//`, `\\`, schemes and `.` segments. Anything it refuses drops both rest and search, and the target is the project home
- A rest or search outside safeRedirectTarget's character set (a `.` in a segment, `+` or `:` in the query) is dropped too: fail safe, and the same rule the login actions apply
- With no `admin` segment in the pathname nothing is kept (only the home is answered), as before
- withSignal keeps the projectAnalytics form (an undefined signal answers the base fetch itself); the host memo always passes a signal
- projectChoicesFor takes `locals` directly rather than a `{ fetch, locals }` source
### 271-08
- The named refusal names apps/frontend/node_modules/$app/tsconfig.json, the configuration svelte-kit sync generates under SvelteKit 3, which the frontend tsconfig extends; .svelte-kit/tsconfig.json does not exist in this tree
- The generator also refuses when the two public modules do not type-check (first five diagnostics printed): an unresolved type would print as any and the comparison would be meaningless
- A member declared only in node_modules (the DOM attributes a component passes through) is not listed one by one; each *Props type gets one `inherits:` line naming the framework types that declare them
- Guarded member types: every exported *Props and *Query type (so PendingTasksAcrossQuery, the parameter of the named writer method) plus ProjectChoice and AdminNavEntry
- Components print as LegacyComponentType (svelte's *.svelte shim under plain tsc); their props are guarded through the *Props types
- The reservations read tracked files (git ls-files) and the working tree for static/ext; message namespaces are checked by file name and by top-level key, as upstreamNamespaces.test.ts does
- The route reservation: a tracked file under apps/frontend/src/routes with a path segment `ext` outside the dispatcher's directory
### 271-09
- The fixture tsconfig extends apps/frontend/tsconfig.json (whose second base is the generated $app/tsconfig), turns composite off and points typeRoots at apps/frontend/node_modules so `$app/types` resolves from tests/
- Messages spelled three ways: nested (en, da, et), dotted (fi, lb), under an `ext.fixture` key (sv, fr)
- Page.svelte declares its data type itself instead of importing it from page.server.ts, so no component imports a server-only path even for types
- page.server.ts's two imports of ../../lib/queue.server carry an inline eslint-disable of no-restricted-imports with a reason: the shared config's deep-relative rule (`^(../){2,}lib`) reads admin/lib/ as the frontend's src/lib/
### 271-10
- Without PLAYWRIGHT_DOWNSTREAM_FIXTURE the wrapper starts the dev server with OPENVAA_INSTANCE_DIR unset, so instance=repo is true even when the caller's shell sets the variable
- The axe tests call the shared core (toScanEntry + assertAxeScan) inside tests of their own, so their titles begin `downstream fixture: ` like the others
- The spec builds the page's path as the literal /admin/ext/overview: buildRoute refuses the dispatcher's empty rest param
- The admin's address prefix, e2e-scratch-downstream-fixture-, lives in the spec, not in INVITATION_ADDRESS_PREFIXES (a throwaway spec adds no helper outside its file); Phase 274 moves it there
### 271-11
- The worked example sits on the contract page before § How the contract changes, so the guarded block stays the page's last section
- The proposed CLAUDE.md text calls $extension and $extension-server Vite aliases (vite.extensionAliases.ts), not SvelteKit aliases as the plan wrote: the code defines them as Vite resolve.alias entries
- The routing page states the central-host landing for any Admin path, not only ext pages, because landingPath keeps every plain sub-path
