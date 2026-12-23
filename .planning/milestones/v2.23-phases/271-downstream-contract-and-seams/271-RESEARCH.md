# Phase 271: Downstream Contract and Seams — Research

**Researched:** 2026-12-18 on `247b5a021` (`feat/multi-tenant-foundations` = origin; v2.21 base `5f2a0ebc1`, itself on `akita-ship-wip`)
**Confidence:** HIGH for the tree (every finding read from it); MEDIUM for six build-tool behaviours named as assumptions (A1–A6), each settled by the first task of the plan that depends on it, with a named fallback
**Mode:** inline (no subagent tool in the planning session); the researcher, pattern-mapper, planner and checker roles were performed in one session and recorded separately, as in Phases 269, 270 and 270.1.
**Base research:** none beyond `.planning/research/multi-tenant/AUDIT.md` § 8 step 6 ("Admin App multi-project … downstream except for the seams and RPCs") and the hand-overs of Phases 265, 266, 268 and 270 in `STATE.md`. The real consumer of the seams, `OpenVAA/deploy-nuortenvaalikone`, was read (read-only) at `/home/user/deploy-nuortenvaalikone` `386762f`.

## Summary

The tree already has a downstream overlay, `instance/`, that a deployment fills by **adding files only**: `staticSettings.json` (merged into `@openvaa/app-shared` at build), `static/` (laid over `apps/frontend/static/`) and `messages/<locale>.json` (overrides of existing keys only). It has no way to add an Admin App page, a navigation entry, a new message, a settings member or a project selection. SvelteKit serves routes from one directory (`apps/frontend/src/routes`), so a downstream page cannot be a native route without adding files inside upstream's tree, which the one real downstream may not do (its allowlist admits `instance/**` and a few named paths). The phase therefore builds the seams **on the existing overlay**: a downstream adds files under `instance/admin/`, `instance/messages/` (a reserved `ext.` namespace) and `instance/static/ext/`, and one upstream dispatcher route serves the pages it registers. A machine-checked contract document and a guard hold the surfaces still, and a fixture in `tests/` uses every seam in its own E2E project.

**Primary recommendation:** ten plans, linear (shared frontend files throughout): the build-time registry and the instance directory (01), the dispatcher route, navigation and project selection (02), message namespaces (03), the settings member and the static prefix (04), the central-host landing and resolution clean-ups 265 deferred here (05), the contract document and its guard (06), the fixture (07), the fixture's E2E project (08), docs and skills (09), orchestrator close (10). No migration, no pgTAP, no Edge Function change.

## Findings

### F1. The instance overlay, as it is now
- `instance/README.md` (upstream ships it alone; "a deployment … customises its instance by **adding files here only**"). Layout: `staticSettings.json`, `static/`, `messages/<locale>.json`. Precedence and validation rules are stated there; the build fails naming the file and key on a bad overlay.
- `instance/staticSettings.json` → `packages/app-shared/tsup.config.ts` `instanceStaticSettings({ overlayPath: '../../instance/staticSettings.json' })`, merged at the **app-shared** build (strict: an unknown key fails, `resolveStaticSettings`).
- `instance/static/` → `apps/frontend/instanceAssets.js#instanceAssetsDir({ repoRoot, frontendDir })` builds a merged copy `apps/frontend/.instance/static-<fingerprint>/`, which `kit.config.js` sets as `files.assets`; `keepAssetsDirFresh` in `vite.config.ts` keeps it alive.
- `instance/messages/<locale>.json` → `apps/frontend/scripts/i18n/instanceMessages.ts#instanceInlangProject` (called from `paraglide.options.ts`), which validates every key as an **override** (`'<key>' is not a message of the frontend catalogue, so it cannot be overridden`) with equal placeholders and tags, and writes a generated inlang project `.instance/project.inlang` whose `pathPattern` swaps in merged copies of the overridden catalogue files.
- Every reader resolves the overlay from the repository root (`new URL('../../', import.meta.url)` + `instance`); nothing lets a test point the frontend at another overlay.
- Turborepo: `apps/frontend/turbo.json` build inputs list `$TURBO_ROOT$/instance/static/**` and `$TURBO_ROOT$/instance/messages/**`, `env: ["BUILD_SHA"]`; `packages/dev-seed/tests/turboBuildInputsGate.test.ts` asserts them (CLAUDE.md § Build System).

### F2. The one real downstream (read-only)
- `deploy-nuortenvaalikone` `.claude/rules/nuorten-2027.md` and `scripts/check-downstream-paths.sh`: the branch may differ from `UPSTREAM_BASE` only by **added regular files** under: `instance/**`, `infra/envs/nuorten-2027/**`, `.planning/workstreams/nuorten-2027/**`, `.github/README.md`, `.github/upstream.conf`, `.github/workflows/downstream-*.yml`, `.claude/rules/*.md`, `scripts/sync-upstream.sh`, `scripts/check-downstream-paths.sh`, `scripts/tests/downstream*.ts`. Its `instance/` holds `README.md` (upstream's), `staticSettings.json` and `messages/{en,fi,sv}.json` (overrides of `dynamic.*`). Its upstream pin is an older branch (`gsd/from-deployment-terraform-supabase` `6530591f`).
- Consequences for upstream (the collision rule): an upstream file created at a path the downstream may also add would make a later sync conflict or be refused. Upstream must therefore never add a file under `instance/` other than `instance/README.md`, nor any path matching `scripts/tests/downstream*.ts`, `.claude/rules/*.md`, `.github/workflows/downstream-*.yml`, `scripts/sync-upstream.sh`, `scripts/check-downstream-paths.sh`. `scripts/tests/` exists upstream (`hostedSettingsParityGate.test.ts` and others), so a new gate test there must not be named `downstream*.ts`.
- A new upstream workflow file arrives at the downstream enabled and its sync reports `new_upstream_workflow=<path>` for the operator; a phase that needs no workflow should add none.
- REQUIREMENTS' boundary names `OpenVAA/vaa-saas` as the downstream that builds every multi-project UI. A contract whose files all live under `instance/` serves both.

### F3. Routing on the central host (Phase 265)
- Admin routes: `apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/**`; `ROUTE.AdminApp*` in `lib/routes/route.ts` (`ADMIN_PROT = \`${ADMIN}/[[project=uuid]]/${PROTECTED_GROUP}\``); params in `lib/routes/params.ts` (`ROUTE_PARAMS`, name-disjoint from search params) and matchers in `src/params.ts` (`defineParams`); `routeConsistency.test.ts` and `route.test.ts` walk the tree; `lib/routes/hostRoutes.ts` classes everything below `ADMIN` as `central`.
- `lib/server/project/namedProjectHandle.ts`: the only place a URL-named project becomes `locals.projectId`, after the session's grants on it are read (`readNamedProjectGrants`); a protected route naming no project redirects (303) to `landingPath(pathname, firstAcceptedProject(...))`, which is `/<locale>/admin/<id>`. `firstAcceptedProject` orders by name then id and ignores status.
- 265's review deferred to this phase (`265-REVIEW-FIX.md`, all still open on the tip): **WR-03** the protected server load reads no `params`, so a client-side switch of project reuses the old admission; **WR-08** the landing redirect drops the sub-path and query; **IN-02** `withSignal` (`hostProjectMemo.ts:136`, `projectAnalytics.ts:189`) and `refuse` (`namedProjectHandle.ts:135`, `projectResolutionHandle.ts:90`) duplicated; **IN-03** `listCallerProjects` (`lib/api/adminWriter.ts`) takes a `fetch` it never reads; **IN-04** the landing project may be archived; **IN-05** the host memo's module doc overstates the 60 s window. (WR-04/WR-05 are Phase 273's.)
- 265 hand-over: "`[[project=uuid]]` and `listCallerProjects` are the seam SEAM-02 replaces". 268 hand-over: the i18n context's `locales` is fixed at init, so a project switcher must reload the document.

### F4. The protected layout and its loads
- `routes/admin/[[project=uuid]]/(protected)/+layout.server.ts`: session → admission (`ADMIN_GRANTS` against `getProjectGrants`) → user data → gate; returns `{ admitted, gate, user }` (or a refusal). It reads no `url`, `route` or `params`.
- Page loads run in parallel with layout loads unless they `await parent()`; the pending-tasks page answers "not admitted → no call". Form actions run without any layout load; upstream pages gate them with `adminFormAction` (`lib/server/admin/requireAdminAction.ts`), failures from `actionFailures.ts` (`badInput`, `forbidden`, `internalError`).
- `AdminNav.svelte` (`lib/dynamic-components/navigation/admin/`): a fixed list of `NavItem`s inside `{#if isAuthenticated}`, then `LanguageSelection`. Covered by `assert:admin-literals`.

### F5. Messages and their types
- `project.inlang/settings.json`: base `en`, seven locales, 53 catalogue files; each file's single top-level key is its namespace (`adminApp.support.json` → `{"adminApp.support": {...}}`).
- `t(key: TranslationKey, params?)` (`lib/i18n/wrapper.ts`): runtime override first, then `m[key]` of the Paraglide output, else the key itself. `TranslationKey` is a committed generated union (`src/lib/types/generated/translationKey.ts`, from the base frontend catalogue only), so a downstream key cannot be a `TranslationKey`.
- Guards: `assert:i18n-catalog-namespaces` (namespace buckets), the translation-structure tests (equal key sets per locale). Neither reserves a namespace.

### F6. Settings
- `StoredSettingsSchema` (`packages/app-shared/src/data/schemas/storedSettings.schema.ts`) is `z.strictObject` at every level; `SupabaseDataProvider._getAppSettings` parses with `parseWithPartialPreserve`, which drops a failing top-level member and logs at `error`. `DynamicSettings` (`settings/dynamicSettings.type.ts`) is the hand-written published type.
- The database validates nothing on write (`106-app-settings.sql` header); `get_public_app_settings` answers seven fixed values only. Neither v2.21 (`origin/feat/admin-content-editing`) nor v2.20 (`origin/feat/voter-production-readiness`) has or plans a top-level `ext` member (their schemas' top-level keys read 2026-12-18: survey … analytics, v2.20 adds `video`).
- `StaticSettings` is pruned to five keys and strict (Phase 269); it is not a place for downstream keys.

### F7. Static assets
- `instance/static/<path>` replaces or adds `apps/frontend/static/<path>`. `apps/frontend/static/` has no `ext/` directory today.

### F8. The admin writer calls the fixture makes
- ACC-01: `SupabaseAdminWriter.listMyProjects()` → `readUserProjects` (`get_user_projects`), and the standalone `listCallerProjects(source)`; answer `UserProjectsOutcome` (`ok` with `projects: UserProject[]` carrying `project_id`, `name`, `status`, `role`).
- ACC-04: `SupabaseAdminWriter.listPendingTasksAcross({ projectIds?, kind?, search?, page })` → `admin_pending_tasks_across`; `ok` with `PendingTasksAcrossPageSchema`.
- `createAdminWriter(source)` (`lib/api/adminWriter.ts`) is the per-request factory.

### F9. Analytics and route guards a new route meets
- `lib/analytics/pageviewRoutes.ts`: "A page route added to the tree must be listed here before it ships; a unit test walks the route tree and fails until it is." A downstream page name is a free path; listed with no parameter it carries none.
- `assert:a11y-scan-wiring`, `assert:admin-literals` (scope `src/routes/admin/`, `src/lib/admin/`, `AdminNav.svelte`).

### F10. E2E
- Opt-in project precedent: `edge-host-mode` (`PLAYWRIGHT_EDGE_HOST_MODE`, refused without `--project`, the wrapper changes the stack it starts, `env-posture.txt` records `edge_mode`), `analytics-consent-free` (`PLAYWRIGHT_ANALYTICS_STANDALONE`). Opt-in projects are not in `restack/E2E-EXPECTED.json` (total 1199); their baselines are their own run directories (`270.1-full-edge-host`, `270.1-full-consent-free`).
- Admin specs sign in themselves on `data-setup-base` (`admin-a11y-scan`: `dependencies: ['data-setup-base']`, empty `storageState`).
- The wrapper starts the dev server with `yarn dev:clean && yarn workspace @openvaa/frontend dev` under `--no-watch`; the dev server compiles Paraglide on start, so the overlay it is given decides its messages.
- Baseline: `tests/e2e-runs/270.1-full-4`, 1199/1199 at `cfe263146`, equal to `E2E-EXPECTED.json`.

### F11. Numbers
- Last migration `00047_support_tickets.sql`, last pgTAP `99-support-queue.test.sql`; v2.21 tops at `00039`/pgTAP `84`, v2.20 at `00034`/`79`. pgTAP files run in lexical order, so `100-` would sort before `11-`; the tree's own convention for a file after a number is a letter suffix (`39a-` … `39e-`), so the next pgTAP after `99-` is `99a-<name>.test.sql`. **This phase needs neither**: the settings member needs no database change (F6).

### F12. Known environment state
- `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/page.svelte.test.ts` fails 5 tests inherited from the v2.21 base (a trailing-space change from its Button `disabledReason` commit); the fix is expected upstream in v2.21. Plans do not fix it and treat those five as a known inherited failure until the next rebase.

## Assumptions (each checked where named)

- **A1** A SvelteKit `alias` entry in `kit.config.js` resolves an import made from a file outside `apps/frontend` (under the repository root) in `vite dev`, `vite build`, vitest (through its own alias list) and svelte-check (through the generated `.svelte-kit/tsconfig.json` paths). Checked by 271-01 Task 1 with a scratch overlay; fallback: a Vite `resolve.alias` entry plus a `paths` entry in the fixture's tsconfig, recorded.
- **A2** vite-plugin-svelte compiles a `.svelte` file outside the Vite root (inside the workspace root, which Vite's `server.fs.allow` admits by default) with the runes option `kit.config.js` forces. Checked by 271-01 Task 1.
- **A3** Tailwind v4 does not scan files outside its base directory; an `@source` line naming the overlay's `admin/` directory makes their classes compile. Checked by 271-01 Task 2 (a class used only in a scratch overlay page appears in the built CSS with the line and not without it).
- **A4** SvelteKit's server-only rule refuses a module whose file name contains `.server.` in the client graph wherever the file lives. Checked by 271-01 Task 2 (a scratch client import of an overlay `page.server.ts` fails the build) and by 271-07 (the fixture's client output holds no text of its server module).
- **A5** The Paraglide compiler reads an extra catalogue file per locale whose keys begin `ext.`, and `m['ext.<ns>.<key>']` answers it. Checked by 271-03 Task 1 against a scratch generated project.
- **A6** SvelteKit accepts a `+page.server.ts` whose `actions` object is built when the module loads from a registry (named actions only, no `default`). Checked by 271-02 Task 1 (a unit test of the module, and the fixture's action in 271-08).

## Pitfalls

- **P1** A downstream `load` would run before the protected layout admits the caller unless the dispatcher awaits `parent()` and checks `admitted` first.
- **P2** A downstream action runs with no layout load; the dispatcher gates every action with the admin gate before calling it.
- **P3** The collision rule of F2: no upstream file under `instance/` but `README.md`; no gate test named `scripts/tests/downstream*.ts`; no `.claude/rules/*.md`; no `.github/workflows/downstream-*.yml`.
- **P4** Turborepo would reuse a frontend build across overlays: the build's inputs gain `$TURBO_ROOT$/instance/admin/**` and its `env` gains `OPENVAA_INSTANCE_DIR`; `turboBuildInputsGate.test.ts` is updated with them.
- **P5** `pageviewRoutes.test.ts` requires the dispatcher route; it is listed with no parameter.
- **P6** `ROUTE_PARAMS`, the param matcher, `routeConsistency.test.ts` and `route.test.ts` all learn the dispatcher's params.
- **P7** The Context Destructuring Rule: `AdminNav` and the dispatcher page read `ctx.X` and `page.data.X` in their tracking scopes; nothing reactive is destructured.
- **P8** The i18n context's `locales` is fixed when the context is created (268): a project selection link reloads the document (`data-sveltekit-reload`).
- **P9** After a fixture run, `apps/frontend/src/lib/paraglide/` (gitignored) holds the fixture's `ext.` messages until the next compile; harmless, never committed, recompiled by the next dev server or build.
- **P10** Vitest does not run the Vite config's plugins: the two virtual modules and the two aliases need entries in `apps/frontend/vitest.config.ts` (stubs under `src/lib/testing/__mocks__/`).
- **P11** `StoredSettingsSchema` is strict at every level; `ext` is added as one member whose value is an object of arbitrary JSON, and the strictness tests gain the case that `ext`'s inner keys are not refused while a sibling unknown key still is.
- **P12** SvelteKit refuses a page that mixes a `default` action with named ones; the registry refuses a downstream `default` action at build so the union of every page's actions never mixes.
- **P13** A downstream page's strings and an `ext.` namespace must never collide with upstream's: the guard asserts the upstream catalogue uses no `ext.` namespace, the upstream static tree no `ext/` directory and the upstream route tree no `ext` segment except the dispatcher.

## Revision 1 corrections (2026-12-18, after `271-PLAN-CHECK-INDEPENDENT.md`)

- **A4 is false.** SvelteKit 3.4.0's `is_server_only_path` returns false for any module outside the Vite root, so an overlay `*.server.*` module imported from a client file would be bundled. The admin-extension plugin's own client-environment refusal is the protection (271-03).
- **F12 is stale.** After the rebase onto v2.21 `e244c6869` the contestant entity page test passes 78/78; no plan accepts a unit failure.
- **Phase start.** `247b5a021` is no longer an ancestor of HEAD; the phase start is `70e97aeac`.
- **Plan count.** Twelve plans, not ten (the old 271-01 split in three).
