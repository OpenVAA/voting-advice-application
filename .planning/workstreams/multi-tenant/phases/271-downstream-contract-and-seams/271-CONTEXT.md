# Phase 271: Downstream Contract and Seams — Context

**Gathered:** 2026-12-18, in assumptions mode (no discuss-phase; planned by a subagent of the main session)
**Status:** Ready for execution; every real choice is an item of `271-OPERATOR-ROUND.md`, and the plans are written at its ★ answers
**Tip at planning:** `247b5a021` (`feat/multi-tenant-foundations` = origin; v2.21 base `5f2a0ebc1`)
**Source research:** `271-RESEARCH.md` (findings F1–F12, assumptions A1–A6, pitfalls P1–P13). The real consumer, `OpenVAA/deploy-nuortenvaalikone`, was read only (`/home/user/deploy-nuortenvaalikone` `386762f`); no plan touches it.

<domain>
## Phase Boundary

A downstream repository adds its own Admin App pages, navigation entries, messages, settings and project selection **by adding files under `instance/`**, never by editing an upstream file; a documented contract names every surface it may add to, a guard fails when a surface changes shape without that document, and a fixture inside this repository's tests uses every seam and passes its own E2E project. This phase delivers SEAM-01 to SEAM-03:

- **SEAM-01** The contract (`apps/docs/.../developers-guide/configuration/downstream-contract/+page.md`, summarised in `instance/README.md`): what a downstream adds (Admin pages under the reserved URL prefix `/admin/[<project>/]ext/<page>`, navigation entries, `ext.` message namespaces, the `ext` settings member, static assets under `/ext/`, a project selection component) and that it never patches an upstream file; the public import surface (`$extension`, `$extension-server`); the guard `yarn assert:downstream-contract` (in `lint:check`), which regenerates the surface description from the code and fails when it differs from the document's marked block, and which also fails when upstream itself uses a reserved name; seen failing on a planted change.
- **SEAM-02** A downstream registers Admin App pages (`instance/admin/pages/<page>/Page.svelte`, optional `page.server.ts`), navigation entries (`instance/admin/nav.json`) and the Admin App's project selection (`instance/admin/ProjectSelection.svelte`) without editing an upstream file; one upstream dispatcher route serves the pages; the landing on the central host keeps the sub-path and prefers a live project.
- **SEAM-03** `tests/downstream-fixture/instance/` is a minimal downstream: one Admin page that calls ACC-01 (`listMyProjects`) and ACC-04 (`listPendingTasksAcross`) through the admin writer, one navigation entry, one `ext.fixture` message namespace in seven locales, a project selection component, one static asset; it builds (`vite build` with `OPENVAA_INSTANCE_DIR` pointing at it) and passes its own opt-in E2E project `downstream-fixture`.

The phase closes on a green full E2E run (`271-full`, judged against `tests/e2e-runs/270.1-full-4` and `restack/E2E-EXPECTED.json`, total 1199, expected delta 0), the fixture's own run (`271-full-downstream`, its first baseline) and `271-full-consent-free` (the analytics route list changes). `edge-host-mode` is not run: no Edge Function, mailer or Edge configuration changes.

Not in this phase: any multi-project UI upstream (the boundary ruling: no project switcher, no Projects/People/Domains page, no combined queue view — the fixture's pages are test fixtures, not product); downstream pages in the Voter or Contestant App; a projectless chooser route on the central host; a database table for downstream settings; any migration or pgTAP file; any Edge Function change; the central-host recovery gap of Phase 270 Q8 (still refused; Phase 272 or downstream); 265's WR-04 and WR-05 (Phase 273); a new GitHub workflow; any edit to `deploy-nuortenvaalikone`.
</domain>

<decisions>
## Implementation Decisions (assumptions; every real choice is an item of `271-OPERATOR-ROUND.md`, planned at ★)

### Where a downstream's files live (Q1, Q13)
- **D-01** Every downstream file lives under the overlay directory, `instance/` at the repository root unless `OPENVAA_INSTANCE_DIR` names another (absolute, or relative to the repository root). One resolver, `apps/frontend/instanceDir.js#instanceDir({ repoRoot, env })`, answers it, and every overlay reader the frontend's Vite configuration loads uses it: `instanceAssets.js`, `scripts/i18n/instanceMessages.ts` (through `paraglide.options.ts`) and the new admin-extension plugin. `instance/staticSettings.json` stays read by the `@openvaa/app-shared` build from the repository's own `instance/`; a non-default overlay directory that holds a `staticSettings.json` is refused at Vite configuration load, naming the file (so it is never silently ignored). The variable is added to the frontend build's Turborepo `env`, and `$TURBO_ROOT$/instance/admin/**` to its inputs (P4).
- **D-02** The collision rule (F2, P3), binding on this phase and stated in the contract: upstream adds no file under `instance/` other than `instance/README.md`, no `scripts/tests/downstream*.ts`, no `.claude/rules/*.md`, no `.github/workflows/downstream-*.yml`, no `scripts/sync-upstream.sh` or `scripts/check-downstream-paths.sh`; the guard of D-16 checks the first and the gate tests' names.

### Admin pages (Q2, Q3, Q4)
- **D-03** A page is a directory `instance/admin/pages/<page>/` with `Page.svelte` (required; default export a component taking `AdminExtensionPageProps`: `data`, `form`, `rest` — the path after the page as a string array) and `page.server.ts` (optional; exports `load` and/or `actions`). `<page>` matches `^[a-z][a-z0-9-]{0,39}$`. Anything else in `instance/admin/` other than `nav.json`, `ProjectSelection.svelte` and `pages/` is refused at build, naming the path; symbolic links are refused (the `instance/messages` rule).
- **D-04** A Vite plugin `openvaa:admin-extension` (`apps/frontend/vite.adminExtension.ts`, pure scanner in `apps/frontend/scripts/extension/adminExtension.ts`) scans the overlay's `admin/` when the configuration loads and serves two virtual modules: `virtual:openvaa/admin-extension` (client-safe: `pages` — page name → component, imported eagerly so server rendering shows the page; `nav` — the validated entries; `ProjectSelection` — the component or `null`) and `virtual:openvaa/admin-extension-server` (server only: `pages` — page name → `{ load?, actions? }`, imported eagerly; `actionNames`; `hasProjectSelection`). With no `instance/admin/`, both answer empty and the build is the plain build. Types of both in `apps/frontend/src/lib/extension/virtual.d.ts`; vitest stubs under `src/lib/testing/__mocks__/` (P10).
- **D-05** One dispatcher route, `apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]/` (`+page.server.ts`, `+page.svelte`), route constant `ROUTE.AdminAppExtension`, params `extPage` (matcher `extPage`: the page-name pattern) and `extRest` in `ROUTE_PARAMS`, listed in `pageviewRoutes.ts` with no parameter (P5), classed `central` by the existing `ADMIN` rule. The server module: `load` awaits `parent()` and answers `{ ext: null }` with no downstream call unless `admitted` (P1); an unknown page answers SvelteKit's 404; otherwise it returns `{ ext: await page.load?.(event) ?? {} }`. `actions` is built once from `actionNames`: each action runs `requireAdminAction` (the gate `adminFormAction` uses) before anything else (P2), then the page's action of that name, or `fail(404)` when the current page has none. A downstream `default` action is refused at build (P12). The page module renders the registered component with `data.ext`, `form` and `rest`.
- **D-06** The reserved URL prefix is `ext` (Q3 ★): upstream adds no Admin route segment `ext` other than the dispatcher (guard, D-16).

### Navigation and project selection (Q5, Q6)
- **D-07** `instance/admin/nav.json` is an array of `{ "page": <page name>, "label": <ext. message key>, "icon": <IconName> }`, at most 12 entries, validated at build (the page exists, the label is an `ext.` key present in the overlay's messages, the icon is an `IconName`), each rendered by `AdminNav` as a `NavItem` after upstream's entries and before `LanguageSelection`, inside the signed-in group, with the href `buildRoute({ route: 'AdminAppExtension', extPage })` (the current project segment kept by the route builder).
- **D-08** Project selection (SEAM-02): when `ProjectSelection.svelte` is registered, the protected layout's server load adds `projectChoices` to its answer: the caller's projects from `listCallerProjects` whose role is an admin shape (`ADMIN_GRANTS`) and which this deployment serves — in `single` mode the pinned project only, in `host` mode every one — each `{ id, name, status, current }`, ordered by name then id; a failed read answers `projectChoices: null` (the component then is not rendered) and is logged. `AdminNav` renders the component at the top of the signed-in group with `{ projects, currentProjectId, hrefFor }`, where `hrefFor(id)` is the Admin home of that project (`/admin/<id>` in host mode, `/admin` in single mode) and every link the component draws must carry `data-sveltekit-reload` (P8; stated in the contract, used by the fixture, asserted by its E2E). With no component registered nothing is read and nothing is rendered. No default selection UI ships upstream (boundary ruling).
- **D-09** WR-03: the protected server load tracks `params.project` (`void params.project`), so a client-side change of project decides admission, the gate and `projectChoices` again; navigation within one project still does not rerun it.

### Messages (Q7, Q8)
- **D-10** A top-level key of `instance/messages/<locale>.json` that begins `ext.` is a **new** namespace, not an override: it is exempt from the "must override a frontend message" rule, must not shadow an upstream namespace, and must exist in the static default locale with the same key set and placeholder set in every other overlay file that has it. The generated inlang project gains one catalogue file per such namespace and compiled locale (`.instance/messages/<locale>/ext.<name>.json`), a locale without the namespace getting the default locale's texts, so every compiled locale has every key (A5). Upstream's catalogue uses no `ext.` namespace (guard, D-16).
- **D-11** `$extension` exports `t`, typed `(key: TranslationKey | ExtensionMessageKey, params?) => string` with `ExtensionMessageKey = \`ext.${string}\``, the same runtime function as `#lib/i18n`'s `t` (no second lookup path). A missing `ext.` key renders as the key, as any missing key does; nav labels are checked at build (D-07).

### Settings and static assets (Q9, Q10)
- **D-12** `StoredSettingsSchema` and `DynamicSettings` gain one optional member `ext`: an object of arbitrary JSON values, passed through by `_getAppSettings` and never read by upstream; readable in a page as `appSettings.ext`. It is as public as the rest of the `app_settings` row (voters read it), which the contract states: never a secret. No database change (the database validates nothing on write). The strictness tests gain: `ext`'s inner keys are accepted; an unknown top-level sibling is still refused.
- **D-13** New downstream assets go under `instance/static/ext/**`, served at `/ext/…`; upstream ships no `apps/frontend/static/ext/` (guard). Replacing an upstream asset stays as today.

### Public import surface (Q11)
- **D-14** Two modules are the only upstream code a downstream imports, through two SvelteKit aliases in `kit.config.js` (A1): `$extension` → `apps/frontend/src/lib/extension/index.ts` (client-safe: `t`, the types `AdminExtensionPageProps`, `ProjectSelectionProps`, `ProjectChoice`, `AdminNavEntry`, `ExtensionMessageKey`, and the admin kit components `AdminPage`, `AdminTable`, `Pagination`, `StatusBanner`, `EmptyState`, `FormField`) and `$extension-server` → `apps/frontend/src/lib/server/extension/index.ts` (server-only by location: `createAdminWriter`, `listCallerProjects`, `adminFormAction`, `badInput`, `forbidden`, `internalError` and their outcome types). Both re-export only; no logic lives there. Their exported names and printed types are a contract surface (D-16). Vitest gets matching aliases (P10).
- **D-15** The overlay's `admin/` directory is added as a Tailwind source (A3) by the admin-extension plugin's transform of `src/app.css` (an `@source "<dir>"` line), only when the directory exists.

### Contract and guard (Q12)
- **D-16** `scripts/assert-downstream-contract.mjs` (`yarn assert:downstream-contract`, appended to `lint:check`): builds the canonical surface lines from code — the constants of `apps/frontend/extensionContract.js` (reserved paths, URL prefix, page-name pattern, nav entry fields and limit, message prefix, settings member, static prefix, overlay variable name), the exported names and printed types of the two public modules (TypeScript compiler API), and the props types of `AdminExtensionPageProps`/`ProjectSelectionProps` — and compares them, as sets of lines, with the fenced block between `<!-- downstream-contract:begin -->` and `<!-- downstream-contract:end -->` in the contract page; it then asserts the reservations: `git ls-files instance` is exactly `instance/README.md`; no `apps/frontend/static/ext`; no upstream catalogue namespace starting `ext.`; no route directory named `ext` under `apps/frontend/src/routes` other than the dispatcher's; no tracked path matching `scripts/tests/downstream*.ts`, `.claude/rules/*.md` or `.github/workflows/downstream-*.yml`. Each failure names the surface and the line. Negative controls in `scripts/tests/extensionContractGate.test.ts` (never `downstream*.ts`, D-02) against a temporary copy: an added export, a renamed nav field, a removed document line, an upstream `static/ext/` file, an `ext.` upstream namespace — each red; and one planted change in the real tree seen red, recorded, reverted.
- **D-17** `apps/frontend/extensionContract.js` is the single definition of every reserved name (the plugin, the message validator, the route matcher, the guard and the docs block all read it); plain JavaScript so Vite's configuration, Node scripts and TypeScript can all import it.

### Central-host landing clean-ups (Q15; 265-REVIEW-FIX deferrals)
- **D-18** WR-08: `landingPath(pathname, search, projectId)` keeps the path after the `admin` segment and the search string, validated as a same-origin path (`safeRedirectTarget` rules), so `/admin/ext/overview?x=1` lands on `/admin/<id>/ext/overview?x=1`. IN-04: `firstAcceptedProject` prefers a project whose status is not `archived`, falling back to an archived one only when nothing else is admitted. IN-02: `withSignal` and `refuse` move to `lib/server/http/` and both callers import them. IN-03: `listCallerProjects` takes `{ locals }` only; callers updated. IN-05: the host memo's doc says "within 60 s of the next successful read".

### E2E (Q14)
- **D-19** `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1` (opt-in, the `edge-host-mode` pattern): the wrapper spawns the dev server with `OPENVAA_INSTANCE_DIR=<repo>/tests/downstream-fixture/instance` and records `instance=fixture` in `env-posture.txt` (`instance=repo` otherwise); the Playwright config collects project `downstream-fixture` (`tests/tests/specs/downstream/downstream-fixture.spec.ts`, `dependencies: ['data-setup-base']`, signs in as the seeded admin as `admin-a11y-scan` does) only under the variable and refuses the variable in a run that does not name its projects. The default suite is unchanged (expected delta 0). The spec, red under a planted control (the plugin answering an empty registry) then green: the navigation entry with its `ext.` label opens the page; the page lists the caller's projects (ACC-01) and the across-queue total and first rows (ACC-04), each equal to what the spec reads itself through the same RPCs with the admin's session; the Finnish texts on `/fi/…` (the suite project offers Finnish); the project selection lists the suite project as current, its link carries `data-sveltekit-reload`; the fixture's named action answers the admin and refuses a signed-out POST; an unknown page answers 404; the static asset is served from `/ext/`; axe passes in light and dark.

### Claude's Discretion
- Internal names inside the plugin and the scanner; the exact error texts (each names the file and the rule); the fixture's page layout and wording; the order of fields in the generated virtual modules; how the guard prints a printed type (stable and deterministic is the requirement).
</decisions>

<canonical_refs>
## Canonical References

- `.planning/workstreams/multi-tenant/ROADMAP.md` § Phase 271 (criteria 1–3), standing rules (a guard counts once seen failing; the seam-shape guard named), the boundary ruling
- `.planning/workstreams/multi-tenant/REQUIREMENTS.md` SEAM-01–SEAM-03; RES-06 (the default way to name the project; the switcher downstream)
- `STATE.md` hand-overs: 265 (`[[project=uuid]]` and `listCallerProjects` are the seam), 268 (the switcher reloads the document; `setProjectLocalesAndRefresh` is the call a downstream subset page makes), 270 (the central-host recovery gap)
- `phases/265-request-scoped-project-resolution/265-REVIEW.md` WR-03, WR-08, IN-02..IN-05 and `265-REVIEW-FIX.md`
- `instance/README.md`; `apps/frontend/{kit.config.js,vite.config.ts,vitest.config.ts,paraglide.options.ts,instanceAssets.js,turbo.json}`; `apps/frontend/scripts/i18n/instanceMessages.ts`
- `apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/{+layout.server.ts,+layout.ts}`, `pending-tasks/` (gated load and actions); `lib/server/project/{namedProjectHandle,namedProjectGrants,hostProjectMemo,projectResolutionHandle}.ts`; `lib/routes/{route,params,hostRoutes}.ts`; `src/params.ts`; `lib/analytics/pageviewRoutes.ts`; `lib/dynamic-components/navigation/admin/AdminNav.svelte`; `lib/api/adminWriter.ts`; `lib/server/admin/{requireAdminAction,actionFailures}.ts`
- `packages/app-shared/src/data/schemas/storedSettings.schema.ts`, `settings/dynamicSettings.type.ts`
- `/home/user/deploy-nuortenvaalikone/.claude/rules/nuorten-2027.md` and `scripts/check-downstream-paths.sh` (read only: the allowlist)
- `Skill("components")` (AdminNav, the dispatcher page, the fixture's components)
</canonical_refs>

<specifics>
## Specific notes

- **Numbers.** No migration, no pgTAP, no refusal code. Had one been needed, the next numbers are `00048` and pgTAP `99a-<name>.test.sql` (the `39a-`…`39e-` precedent; `100-` sorts before `11-`); recorded so a later phase does not have to re-derive it.
- **Known inherited unit failure.** `apps/frontend/src/routes/contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/page.svelte.test.ts` fails 5 tests from the v2.21 base (Button `disabledReason` trailing space); expected fixed in v2.21. Every plan treats exactly those five as known and inherited; any other red blocks.
- **Downstream** (`deploy-nuortenvaalikone`, read-only): nothing is asked of it. Its existing `instance/` files keep working unchanged (no rule that accepts them changes; the `ext.` exemption only adds). It can adopt any seam by adding files under `instance/`, which its allowlist admits.
- **CLAUDE.md** is not edited by any plan; 271-09's SUMMARY carries the proposed text (the two aliases beside the four subpath imports; the downstream contract in § Settings Architecture or § Frontend).
</specifics>

<deferred>
## Deferred

- Downstream pages in the Voter and Contestant Apps (a later contract version).
- A landing hook (choosing a downstream page for a projectless `/admin`); WR-08 already keeps a sub-path, so a downstream links to `/admin/ext/<page>`.
- A permission field on navigation entries (a page refuses by its own RPC refusals).
- A CI job that builds the fixture (no new workflow; the close plan builds it).
- 265 WR-04, WR-05 (Phase 273); the central-host recovery gap (Phase 272 or downstream).
</deferred>

---

*Phase: 271-downstream-contract-and-seams*
