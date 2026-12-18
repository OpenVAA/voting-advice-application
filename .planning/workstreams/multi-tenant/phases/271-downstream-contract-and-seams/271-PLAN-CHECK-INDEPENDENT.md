# Phase 271: independent plan check

**Checked:** 2026-12-18, on `dc04c5a26` (`feat/multi-tenant-foundations`, rebased onto v2.21 `e244c6869`). Read: ROADMAP § Phase 271, REQUIREMENTS SEAM-01..03, `271-CONTEXT.md` (D-01..D-19), `271-RESEARCH.md`, `271-OPERATOR-ROUND.md`, `271-PATTERNS.md`, `271-VALIDATION.md`, the planner's `271-PLAN-CHECK.md`, `271-01`..`271-10-PLAN.md`. Checked against the tree, the installed SvelteKit 3.4.0 source, `apps/frontend/Dockerfile`, `infra/scripts/build-push-image.sh`, `turbo.json`, `tests/playwright.config.ts`, and the real consumer `/home/user/deploy-nuortenvaalikone` at `386762f` (read only; not modified).

**Verdict: ISSUES FOUND — 2 blockers, 14 warnings, 6 info.** The planner's self-check (PASS) missed both blockers.

## What was confirmed

- **Requirement coverage.** SEAM-01 (01, 06, 09), SEAM-02 (01–05, 08), SEAM-03 (07, 08, 10) are each in a plan's `requirements` and have tasks. Roadmap criteria 1–3 map to tasks; the green full run at phase end is 271-10.
- **Dependencies.** Linear 01 → 10, no cycle, no forward reference; shared files (`AdminNav.svelte` 02/03, `instanceMessages.ts` 01/03, `instanceAssets.js` 01/04, the protected `+layout.server.ts` 02/05, `vitest.config.ts` 01 T1/T2) are serialised by the chain. 02's use of `listCallerProjects` before 05 narrows it is stated.
- **Docker image.** `apps/frontend/Dockerfile` copies `instance` into `base`, and `production` is `FROM base`, so the image's `yarn workspace @openvaa/frontend build` sees `instance/admin/**`. `build-push-image.sh` builds from `git archive` of the commit, so a downstream's committed `instance/` reaches the image. Overlay files resolve `svelte` from `/opt/node_modules` (hoisted; `nodeLinker: node-modules`), the same copy the app uses. `tests/` is not copied, so the fixture never reaches an image.
- **Default E2E list.** `playwright test --list --grep-invert @probe` on the tip: 1199, every project equal to `restack/E2E-EXPECTED.json`, and every title equal to `tests/e2e-runs/270.1-full-4/results.json` (diff empty), although `270.1-full-4`'s head `cfe263146` is no longer an ancestor of HEAD. Every default project selects by its own `testDir`/`testMatch`, so `tests/tests/specs/downstream/` is outside each default project; the opt-in project is isolated.
- **Action gate.** `requireAdminAction` → `requireAdminIdentity` verifies the session (`safeGetSession`), refuses `locals.projectId === undefined`, and asks `callerMayOnProject('project.edit_questions')` of the request's project, so a gated downstream action has project authority. SvelteKit 3.4.0 looks actions up with `Object.hasOwn` (`runtime/server/page/actions.js`), so `?/constructor` and friends 404.
- **Load gate.** The dispatcher awaits `parent()` and checks `admitted` before any downstream call, the pending-tasks pattern; the protected server load's `admitted` is an admin grant on this project.
- **The inherited unit failure is gone.** `contestant/(protected)/[entityType=servedEntityType]/[entityId=uuid]/page.svelte.test.ts`: 78/78 pass on the tip (W-03).
- **No DB change, no Edge change, no CLAUDE.md edit, no new workflow, the gate test not named `downstream*.ts`.** Confirmed in every plan.

---

## Blockers

### B-01. The contract guard fails `lint:check` in every real downstream, including the one it is written for

- **Plan / task:** 271-06 Task 1 (`reservationFindings`, `assert:downstream-contract` appended to `lint:check`); D-16; 271-06 truth 3.
- **Finding:** the reservations assert that `git ls-files instance` is exactly `instance/README.md` and that no tracked path matches `scripts/tests/downstream*.ts`, `.claude/rules/*.md` or `.github/workflows/downstream-*.yml`. Those are exactly the files a downstream adds. In `deploy-nuortenvaalikone` at `386762f`, four reservations fail at once: `instance/{staticSettings.json,messages/en.json,fi.json,sv.json}`, `.claude/rules/nuorten-2027.md` (and `nuorten-2027-operator.md`), `.github/workflows/downstream-guard.yml`, and its `scripts/tests/downstream*.ts`. After its next sync, upstream's `yarn lint:check` is permanently red there. A downstream may not edit `package.json` to drop the link, so the only way to make it green is the patch the contract forbids. Its `deploy.yml` checks job does not run `lint:check` today, but its inherited `main.yaml` does, and so would any CI of `vaa-saas`. A guard that makes upstream's own gate unusable downstream breaks the phase goal ("without patching any upstream file").
- **Fix:** split the guard into its two halves. (a) The surface comparison (generated lines against the docs block) runs everywhere. (b) The reservations run **only in upstream**: skip them, printing `downstream_contract: reservations skipped (downstream checkout)`, when the checkout is a downstream. Name the test in the contract, for example "`.github/upstream.conf` is tracked", which is the downstream's own marker and on the reserved list (see W-12), or `OPENVAA_UPSTREAM_REPO` / the `origin` URL. Add a negative-control case to `extensionContractGate.test.ts`: a temporary copy with `.github/upstream.conf`, `instance/staticSettings.json` and `.claude/rules/x.md` stays green, and the same copy without `upstream.conf` goes red. Say in the contract page that a downstream runs `lint:check` unchanged.

### B-02. The page layout rules out any shared or sub-component, server helper or style outside one file per page

- **Plan / task:** 271-01 Task 2 (scanner truth: "refuses … any other entry in `admin/` or a page directory"); D-03; D-15 (`@source` names only `admin/`); 271-07 import allowlist ("relative inside the fixture").
- **Finding:** `admin/` may hold only `nav.json`, `ProjectSelection.svelte` and `pages/`, and a page directory only `Page.svelte` and `page.server.ts`. A downstream's multi-project Admin UI (the roadmap goal; REQUIREMENTS names `vaa-saas`) cannot split a page into components, share a table or a dialog between pages, or keep a server helper beside its loads. The only way out is a file elsewhere under `instance/` (for example `instance/lib/`), which the scanner does not see. That file is then outside the Tailwind `@source`, so its classes do not compile, and outside the server-only protection (see W-01). The contract would not document any of this. Each page would have to be one monolithic `Page.svelte`. That is a scope reduction of SEAM-02, decided in assumption mode and not put to the operator (no operator-round item covers it).
- **Fix:** reserve one shared directory, for example `instance/admin/lib/**` (any depth, any `.svelte`/`.ts`/`.json`, symlinks still refused), and allow extra files inside a page directory other than the two reserved names. Add the whole `admin/` tree, not only `pages/`, as one `@source`. Apply W-01's server-only refusal to every `*.server.*` file and every `server/` directory under the overlay. Put the shared directory in `extensionContract.js` (`ADMIN_SHARED_DIR`), in the contract page and in the guard's lines. Give the fixture one shared component and one server helper so 271-07/08 prove the path end to end. Add operator-round item Q19 (★ shared `admin/lib/`; alternative: one file per page, recorded as a limitation in the contract).

---

## Warnings

### W-01. A4 does not hold: SvelteKit never treats a module outside the app root as server-only

- **Plan / task:** 271-01 Task 2 (A4 "settled by hand"), RESEARCH A4, threat T-271-02, 271-07 Task 2.
- **Finding:** `@sveltejs/kit/src/exports/vite/utils.js#is_server_only_path` returns `false` for any id not under the Vite root (`apps/frontend`): "Modules outside the root or in `node_modules` are never considered server-only by path." A `Page.svelte` that imports its sibling `page.server.ts` (or any `instance/**/x.server.ts`) builds silently, and that module's text, secrets included, ships to the browser. The plan has a fallback (the plugin refuses a client-side import of a `page.server.ts`), but it treats the fallback as conditional and scopes it to `page.server.ts` only. `$extension-server` is still guarded, because it resolves inside the root under `/server/`.
- **Fix:** make the fallback the plan, not a contingency. In `vite.adminExtension.ts`, a `resolveId` (or `load`) check that refuses, in a client environment (`this.environment.config.consumer === 'client'`), any overlay module whose path matches `/[/.]server\.[^/]+$/` or `/\/server\//`, and the server virtual module itself. Unit-test both refusals, and keep 271-07's marker grep. Record A4 as "false, checked in kit 3.4.0 source" in 271-01's SUMMARY, and fix RESEARCH's wording in the SUMMARY's notes.

### W-02. `pages[extPage]` reads the prototype: `/admin/ext/constructor` answers 200, not 404

- **Plan / task:** 271-02 Task 1 (`const page = pages[event.params.extPage]`; `+page.svelte` `pages[page.params.extPage]`); `renderClientModule`/`renderServerModule` emit object literals.
- **Finding:** `constructor` matches `^[a-z][a-z0-9-]{0,39}$`. `pages['constructor']` is `Object`, which is truthy, so the load answers `{ ext: {} }` instead of a 404, and the page renders `Object` as a component (a blank 200, or a render error). No privilege is gained, because the load and the actions stay gated, but the "unknown page answers 404" truth is false for that name.
- **Fix:** emit `Object.freeze(Object.assign(Object.create(null), {...}))`, or a `Map`, for `pages` in both virtual modules, and look pages up with `Object.hasOwn`. Add a `constructor` case to `page.server.test.ts` (→ 404) and to `extPage.test.ts`, or reserve `constructor` in the page-name rule.

### W-03. The "five inherited unit failures" caveat is stale and would mask a regression

- **Plan / task:** 271-01 `<execution_constraints>` ("Known inherited failure"), 271-10 truth 2, Task 1 step 2, acceptance; CONTEXT § Specific notes; RESEARCH F12; VALIDATION § Full unit command and § Known inherited failure.
- **Finding:** after the rebase onto v2.21 `e244c6869`, that file passes 78/78. The plans tell executors to accept five failures there "and no other". A regression in that file during 271 would be waved through as "inherited".
- **Fix:** each executor reads the plans with that caveat removed: `yarn test:unit` is all green, with no known failure. 271-10's truth and acceptance read "`yarn test:unit` green". Update VALIDATION's two lines when the phase is next touched.

### W-04. The phase start `247b5a021` is no longer an ancestor of HEAD

- **Plan / task:** 271-10 truth 1, Task 1 step 1, verify (`git diff --name-only 247b5a021..HEAD -- apps/supabase`); context "the parent of the planning commit"; CONTEXT/RESEARCH "Tip at planning".
- **Finding:** `git merge-base --is-ancestor 247b5a021 HEAD` is false. The planning commit `dc04c5a26`'s parent is `70e97aeac`. The two-dot diff compares trees, so it happens to print nothing today, but it measures against a tree that is not this phase's base, and any later v2.21 change under `apps/supabase` picked up by a rebase would make it red for a reason unrelated to 271.
- **Fix:** use `70e97aeac` (the parent of `dc04c5a26`) as the phase start in 271-10, or record `git rev-parse dc04c5a26^` at 271-01 start and use that. Re-derive it after any further rebase.

### W-05. "`--list` equals 1199" is false without `--grep-invert @probe`

- **Plan / task:** 271-08 Task 1 step 4 and acceptance; 271-10 Task 1 step 4 (`npx playwright test --list` (default) → 1199).
- **Finding:** a bare `--list` on the tip prints **1202** (the three `_probes` tests). 1199 is the gate suite as the wrapper and `test:e2e` run it.
- **Fix:** write the command out: `cd tests && npx playwright test --list --grep-invert @probe` → 1199 (compare per project against `E2E-EXPECTED.json`); for the opt-in, `PLAYWRIGHT_DOWNSTREAM_FIXTURE=1 npx playwright test --list --project downstream-fixture`.

### W-06. Turborepo does not hash the overlay's content when `OPENVAA_INSTANCE_DIR` names another directory

- **Plan / task:** 271-01 Task 1 (turbo `env` + `$TURBO_ROOT$/instance/admin/**`), T-271-03, P4.
- **Finding:** the inputs cover only the repository's `instance/`. With `OPENVAA_INSTANCE_DIR=tests/downstream-fixture/instance`, turbo hashes the variable's value (the same path every time) and not the files behind it. A changed fixture, or any non-default overlay, gets a stale cached frontend build from `yarn build`. 271-07 sidesteps this by building "directly, not through Turborepo", but nothing stops a developer or a future CI job from building it through turbo. The input list also lacks `instance/README.md`'s siblings outside `admin/`, `messages/` and `static/`, which B-02's fix would add.
- **Fix:** add `$TURBO_ROOT$/tests/downstream-fixture/instance/**` to the frontend build's inputs (it is upstream's only non-default overlay), and state in the contract and in `instanceDir.js`'s TSDoc that a non-default overlay outside the repository's `instance/` must be built without the turbo cache (`--force`), or refuse a non-default directory under turbo. Assert the new input in `turboBuildInputsGate.test.ts`.

### W-07. The `ext.` namespace rule is keyed on the raw top-level key; the overlay convention is nested objects

- **Plan / task:** 271-03 Task 1 (behaviour: "a namespace `ext` alone … treated as an override (and refused as unknown)"); D-10.
- **Finding:** `validateInstanceMessages` flattens each file (`flattenMessageNodes`). The real downstream writes nested objects (`{"dynamic": {"appName": …}}`), and the shipped catalogue's namespaces are dotted top-level keys (`"adminApp.support"`). Under the planned rule, a downstream writing the natural `{"ext": {"fixture": {...}}}` gets "`ext.fixture.title` is not a message of the frontend catalogue, so it cannot be overridden". That error is misleading, and the same keys pass when written as `"ext.fixture"`.
- **Fix:** classify by the **flattened** key. A key starting `ext.` belongs to the namespace `ext.<first segment>`, whichever way the file nests it. Test both spellings (nested and dotted) producing the same generated files, and give the refusal of a bare `ext` key its own message naming the rule.

### W-08. The `@source` transform must run before `tailwindcss()`, not merely "before `sveltekit(...)`"

- **Plan / task:** 271-01 Task 2 action ("registered in `vite.config.ts` before `sveltekit(...)`, beside `settingsTheme`").
- **Finding:** `vite.config.ts` orders `settingsTheme` → `tailwindcss()` → paraglide → `sveltekit()`. A plugin placed after `tailwindcss()` but before `sveltekit()` satisfies the plan's text, yet Tailwind would never see the `@source` line, and A3's check would pass only if the executor happened to put it first.
- **Fix:** state "immediately after `settingsTheme(...)` and before `tailwindcss()`", and add a `vite.adminExtension.test.ts` (or config test) case asserting that order.

### W-09. AdminNav pulls every downstream page component into the bundle of every Admin page, the signed-out login page included

- **Plan / task:** 271-02 Task 2 (`import { nav, ProjectSelection } from 'virtual:openvaa/admin-extension'`); D-04 (one client module with eager `pages`).
- **Finding:** `AdminNav` is rendered by `routes/admin/+layout.svelte`, so it is on `/admin/login` and `/admin/forgot-password`. Importing the module that also exports `pages` puts every downstream `Page.svelte` (eagerly imported) into that client graph. That is bundle weight on every Admin page, and downstream admin client code served to anonymous visitors.
- **Fix:** split the client side into `virtual:openvaa/admin-extension-nav` (`nav`, `ProjectSelection`) for `AdminNav`, and `virtual:openvaa/admin-extension` (`pages`) for the dispatcher page only. Adjust `virtual.d.ts`, the stubs and the guard's lines.

### W-10. The guard's "printed types" cannot see Svelte component props or the writer's methods

- **Plan / task:** 271-06 Task 1 (`contractShapeLines` with the TypeScript compiler API); D-14, D-16.
- **Finding:** `$extension` re-exports `.svelte` components (`AdminPage`, `AdminTable`, …). The plain TS compiler resolves `*.svelte` through Svelte's ambient declaration, so the printed type is a generic `Component`/`any`, and a prop rename passes the guard. `createAdminWriter: (source) => SupabaseAdminWriter` prints only the class name, so a change to `listMyProjects` or `listPendingTasksAcross`, the calls SEAM-03 names, passes too. The program also needs the frontend's `#lib` subpath imports, `$app`/`$env` and the virtual modules' declarations, so it must use `.svelte-kit/tsconfig.json`, which exists only after `svelte-kit sync`.
- **Fix:** either (a) generate component lines with `svelte2tsx` (already present through svelte-check) and expand the writer to the methods the contract names, or (b) state in the contract that component props and writer methods are outside the guarded surface, and guard the props types `AdminExtensionPageProps` etc. only. Pin `TypeFormatFlags.NoTruncation`. Make the guard run `svelte-kit sync`, or refuse with a named message when `.svelte-kit/tsconfig.json` is missing. Add a negative control for the chosen depth (a renamed prop of a re-exported component).

### W-11. The import surface is too thin for an Admin UI, and framework imports are unstated

- **Plan / task:** D-14 (`$extension` kit list), 271-07 truth 4 (imports limited to `$extension`, `$extension-server`, `svelte`, relative).
- **Finding:** the kit list has no `Button`, `Input`, `Select`, `Icon`, `Loading` or kit dialog, so a downstream must hand-write the raw `<button>`/`<input>`/`<dialog>` markup that upstream's own `assert:admin-kit-markup` forbids in the Admin App. The fixture allowlist also forbids `$app/forms` (`enhance`), `$app/state`, `$app/navigation` and `@sveltejs/kit` (`fail`, `error`, `redirect` in `page.server.ts`). The contract does not say whether SvelteKit's own modules are allowed.
- **Fix:** add `Button`, `Input`, `Select`, `Icon` and the kit's dialog/confirm to `$extension` (they are what `assert:admin-kit-markup` points pages at), and state in the contract that `svelte`, `svelte/*`, `$app/*` and `@sveltejs/kit` are allowed framework imports and that no package can be added (a downstream cannot edit `package.json`). Widen the fixture allowlist accordingly, and use `enhance` in the fixture's `ping` form.

### W-12. The reserved-path list omits two of the real allowlist's exact paths

- **Plan / task:** D-02, D-16, 271-06 truth 3 / threat T-271-15.
- **Finding:** `deploy-nuortenvaalikone`'s allowlist also holds `.github/README.md` and `.github/upstream.conf` (exact), which any downstream on its scheme adds; upstream tracks neither today. The collision rule and the guard leave them out.
- **Fix:** add both to the collision rule in the contract and to the reservations, under B-01's upstream-only half. `infra/envs/<name>/**` and `.planning/workstreams/<name>/**` are per-downstream names: state that in the contract instead of guarding them.

### W-13. `settings.ext` has a reader and no writer; the contract must name the write route

- **Plan / task:** 271-04 Task 1; D-12; 271-06 Task 2 (settings section).
- **Finding:** upstream has no writer of `app_settings.settings` in the frontend (only `packages/dev-seed`), so a downstream page must update the row through `locals.supabase` under RLS (`project.edit_app_settings`, which project editors also hold). The column is one JSON document, so a naive read-modify-write of the whole column can clobber a concurrent write of another member.
- **Fix:** in the contract's settings section, name the supported write route (an update of `settings` through the caller's client, with RLS as the authority, and a read-modify-write of `settings.ext` only), state who may write it (holders of `project.edit_app_settings`, editors included), and state that it is public. Or expose a small `setSettingsExt(projectId, value)` through `$extension-server`, if a jsonb-merge write needs no migration.

### W-14. Plan 271-01 is over the scope threshold

- **Plan / task:** 271-01 (24 files in `files_modified`; Task 1 alone 16 files, plus the operator round and the A1/A2 spike); 271-02 (16 files) and 271-07 (15, seven of them message JSON) are at the line.
- **Finding:** the rubric's limit is 15 files per plan. 271-01 Task 1 bundles four separable changes: the overlay resolver and its three readers, the contract constants, the aliases and public modules, and the Turborepo inputs.
- **Fix:** split 271-01 Task 1 into its own plan (resolver, readers, Turborepo inputs, operator round) and fold the constants, aliases and public modules into the scanner/plugin plan. Or keep it and record the size as accepted. 02 and 07 can stay as they are.

---

## Info

- **I-01** (271-10 Task 2, run 3): `271-full-consent-free` is a third closing run beside `271-full` and `271-full-downstream`. It is justified under CLAUDE.md, because 271-02 changes `pageviewRoutes.ts`, a helper the `analytics-consent-free` project drives. No other targeted E2E run is scheduled; 271-08's red and green runs are the new spec's own. Compliant with the 2026-12-17 ruling.
- **I-02** (D-03): a page named `build` or `node_modules` is dropped from the Docker context by `.dockerignore` (`**/build`, `**/node_modules`), so it builds locally and is missing in the image. Reserve both names in `ADMIN_PAGE_NAME_PATTERN`'s rule.
- **I-03** (D-08): `hrefFor(id)` gives `/admin/<id>` with no locale prefix. That is defensible, since the target project's locales differ, but it departs from "build hrefs with `localizeHref`". Say so in the contract.
- **I-04** (D-05): the `default`-action refusal runs at server-module evaluation, so in `vite dev` it surfaces as a 500 on the first Admin request rather than at config load. The build's analyse step catches it. Note this in the contract.
- **I-05** (271-01): an `OPENVAA_INSTANCE_DIR` outside the repository is outside Vite's default `server.fs.allow` (the workspace root), so `vite dev` answers 403 for its files. Either refuse a directory outside the repository root in `instanceDir`, or add it to `fs.allow`.
- **I-06** (271-09 acceptance): `grep -rn "271\|SEAM-\|D-[0-9]"` over the docs pages can false-match a number or a word in the worked example. Anchor it (`\bphase 271\b`, `\bSEAM-0`, `\bD-[0-9]{2}\b`).

## Dimension summary

| Dimension | Result |
|---|---|
| 1 Requirement coverage | pass (each SEAM in a plan's `requirements`, with tasks) |
| 2 Task completeness | pass (files/action/verify/done on every task) |
| 3 Dependencies | pass (linear, acyclic) |
| 4 Key links | warning (W-09 nav/page coupling; W-13 settings write unwired) |
| 5 Scope | warning (W-14) |
| 6 must_haves derivation | pass, with W-02 making one truth false as written |
| 7 Context compliance | pass with D-01..D-19 covered; **B-02** is a scope reduction of SEAM-02 decided in assumption mode |
| 7c Tier compliance | skipped (no responsibility map) |
| 8 Nyquist | pass (VALIDATION.md exists, every task has an automated verify); W-03 and W-05 correct two of its expectations |
| 9 Cross-plan data contracts | warning (W-07) |
| 10 CLAUDE.md compliance | pass (comment hygiene, seven locales, context rule, no CLAUDE.md edit, E2E ruling) |
| 11 Research resolution | pass (no open questions section; A1–A6 settled in execution), but A4 is false (W-01) |
| 12 Pattern compliance | pass |
| Downstream allowlist | **fail** (B-01); every seam is otherwise fed from `instance/**` only |
| Security | warnings W-01, W-02 |

## Structured issues

```yaml
issues:
  - {plan: "271-06", task: 1, dimension: claude_md_compliance/goal, severity: blocker, description: "reservations fail lint:check in every downstream (deploy-nuortenvaalikone: instance files, .claude/rules, downstream-guard.yml, scripts/tests/downstream*)", fix_hint: "run reservations only in upstream; skip when .github/upstream.conf is tracked; gate-test both"}
  - {plan: "271-01", task: 2, dimension: scope_reduction, severity: blocker, description: "admin/ and page dirs refuse every extra file: no shared components, helpers or styles", fix_hint: "reserve instance/admin/lib/**, allow extra files in page dirs, @source whole admin/, server-only refusal over overlay; operator-round Q19"}
  - {plan: "271-01", task: 2, dimension: security, severity: warning, description: "A4 false in kit 3.4.0: outside-root modules never server-only", fix_hint: "make plugin refusal mandatory for *.server.* and /server/ overlay modules in client env; test"}
  - {plan: "271-02", task: 1, dimension: security, severity: warning, description: "pages['constructor'] is Object: 200 instead of 404", fix_hint: "null-prototype registry + Object.hasOwn; test case"}
  - {plan: "271-01/271-10", dimension: verification_derivation, severity: warning, description: "stale five-inherited-failures caveat; file passes 78/78", fix_hint: "require yarn test:unit fully green"}
  - {plan: "271-10", task: 1, dimension: dependency_correctness, severity: warning, description: "phase start 247b5a021 not an ancestor of HEAD", fix_hint: "use 70e97aeac (dc04c5a26^)"}
  - {plan: "271-08/271-10", dimension: verification_derivation, severity: warning, description: "--list is 1202 without --grep-invert @probe", fix_hint: "spell out the command"}
  - {plan: "271-01", task: 1, dimension: key_links, severity: warning, description: "turbo hashes OPENVAA_INSTANCE_DIR value, not the directory it names", fix_hint: "add tests/downstream-fixture/instance/** input; document --force for other dirs"}
  - {plan: "271-03", task: 1, dimension: cross_plan_data_contracts, severity: warning, description: "ext. rule on raw top-level key vs flattened nested overlay convention", fix_hint: "classify by flattened key; test nested and dotted"}
  - {plan: "271-01", task: 2, dimension: task_completeness, severity: warning, description: "plugin must precede tailwindcss()", fix_hint: "state order; test it"}
  - {plan: "271-02", task: 2, dimension: key_links, severity: warning, description: "AdminNav imports module exporting all page components (login page bundle)", fix_hint: "separate nav virtual module"}
  - {plan: "271-06", task: 1, dimension: verification_derivation, severity: warning, description: "printed types miss Svelte props and writer methods; needs .svelte-kit tsconfig", fix_hint: "svelte2tsx or documented narrower surface; NoTruncation; sync precondition"}
  - {plan: "271-01/271-07", dimension: goal, severity: warning, description: "no Button/Input/Select/Icon/dialog; $app/* and @sveltejs/kit unstated", fix_hint: "extend $extension; state framework imports allowed"}
  - {plan: "271-06", dimension: context_compliance, severity: warning, description: ".github/README.md and .github/upstream.conf missing from collision rule", fix_hint: "add to upstream-only reservations"}
  - {plan: "271-04/271-06", dimension: key_links, severity: warning, description: "settings.ext has no documented write route", fix_hint: "document RLS write of settings.ext or add a writer method"}
  - {plan: "271-01", dimension: scope_sanity, severity: warning, description: "24 files (Task 1: 16)", fix_hint: "split Task 1 into its own plan or record acceptance"}
```

## Recommendation

Two blockers need a revision before execution. B-01 is a small, local change to 271-06 (an upstream-only switch for the reservations, plus one gate-test case). B-02 needs an operator answer (a new Q19) and touches 271-01 Task 2, the contract and the fixture. W-01 and W-02 are security fixes that should land with 271-01/02. The rest are wording fixes the executors can take as amendments.

---

## Revision 1 (2026-12-18)

Applied by the planner on the orchestrator's rulings (operator away; every ruling reversible). Plans are renumbered (W-14): old 271-01 → 271-01 + 271-02 + 271-03; old 02..10 → 04..12. Plan references below are the **new** numbers. Every plan passes `gsd-sdk query verify.plan-structure` and `frontmatter.validate --schema plan`. No test was run.

| Finding | Fix | Where |
|---|---|---|
| **B-01** | The guard has two halves: the surface comparison runs everywhere; the reservations run only in upstream and are skipped, printing `downstream_contract: reservations skipped (downstream checkout)`, when `.github/upstream.conf` is tracked (`isDownstreamCheckout`). Gate-test cases: a downstream-shaped copy (`.github/upstream.conf`, `.github/README.md`, `instance/staticSettings.json`, `instance/messages/en.json`, `.claude/rules/x.md`, `.github/workflows/downstream-guard.yml`, `scripts/tests/downstreamGuard.test.ts`) green; the same copy without `upstream.conf` red naming each path. The contract page says a downstream runs `lint:check` unchanged. Confirmed against `/home/user/deploy-nuortenvaalikone` `386762f` (read only): it tracks `.github/upstream.conf`, so every file that tripped the old reservations is exempt; it has no `ext.` key, no `static/ext`, no `ext` route, and its docs page and public modules would be upstream's unchanged, so the surface half compares equal. | 271-08 truths 3–4, 6, Task 1, Task 2 step 1, T-271-28; CONTEXT D-16 amendment |
| **B-02** | `instance/admin/lib/**` reserved for shared components and helpers (any depth); extra `.svelte`/`.ts`/`.json` files allowed in a page directory (only `Page.svelte`/`page.server.ts` reserved); symlinks still refused; `@source` names the whole `admin/` tree; `ADMIN_SHARED_DIR` in `extensionContract.js`; the contract and the guard lines carry it; the fixture gets `admin/lib/ProjectsTable.svelte` and `admin/lib/queue.server.ts`. Recorded as operator-round **Q19**, answered at ★ "pages may compose shared modules under instance/admin/lib and their own directory" (stop alternative: monolithic `Page.svelte` only). | 271-02 Task 2; 271-03 truth 3, Task 2 (A3 on a `lib/` component); 271-08 Task 2; 271-09; OPERATOR-ROUND Q19; CONTEXT D-03, D-15 amendments |
| **W-01** | The plugin's client-environment refusal is mandatory: the server virtual module and every overlay module matching `*.server.*` or under a `server/` directory (`ADMIN_SERVER_ONLY_PATTERNS`, `isServerOnlyOverlayPath`); unit cases plus a programmatic Vite client build that rejects a `Page.svelte` importing `page.server.ts`, `lib/x.server.ts` or `lib/server/y.ts` and builds without the import; planted control. A4 recorded false (kit 3.4.0 source) in 271-03's SUMMARY; RESEARCH corrected. | 271-02 interface; 271-03 truth 2, Task 2, T-271-02; 271-09 marker in the shared helper; VALIDATION A4; RESEARCH § Revision 1 corrections |
| **W-02** | Registries emitted as `Object.freeze(Object.assign(Object.create(null), …))`; dispatcher and page look up with `Object.hasOwn`; unit tests for `constructor`, `__proto__`, `toString` on the evaluated modules, the load, the actions and the page; planted plain-index control. | 271-02 truth 6, Task 2; 271-04 truth 1, Task 1, T-271-26 |
| **W-03** | "Five inherited unit failures" removed everywhere: `yarn test:unit` must be fully green in every plan. | 271-01 execution constraints; 271-12 truth 2, Task 1, acceptance; CONTEXT § Specific notes; VALIDATION; RESEARCH § Revision 1 corrections |
| **W-04** | Phase start `70e97aeac` (`dc04c5a26^`), with an ancestry check and re-derivation after any rebase. | 271-12 truth 1, context, Task 1, verify; CONTEXT; VALIDATION |
| **W-05** | `cd tests && npx playwright test --list --grep-invert @probe` → 1199 (bare `--list` is 1202); opt-in list command written out. | 271-10 Task 1 step 4, acceptance, T-271-20; 271-12 Task 1 step 4; VALIDATION |
| **W-06** | Turborepo input `$TURBO_ROOT$/tests/downstream-fixture/instance/**` added and asserted; `instanceDir.js` TSDoc and the contract say any other non-default overlay is built directly or with `--force`. | 271-01 truths 3–4, Task 2; 271-08 Task 2 |
| **W-07** | Messages classified by flattened key (`ext.<first segment>` namespace, nested or dotted); nested/dotted spellings byte-equal; bare `ext`/`ext.<ns>` leaf refused with its own message; leaf/prefix and double spelling refused. | 271-05 truths 1–3, Task 1, Task 2; fixture uses both spellings (271-09) |
| **W-08** | Plugin `enforce: 'pre'`, registered immediately after `settingsTheme(...)` and before `tailwindcss()`; test loads `vite.config.ts` and asserts the order. | 271-03 truth 4, Task 1 |
| **W-09** | Three virtual modules: `admin-extension-nav` (nav, `ProjectSelection`) for `AdminNav`, `admin-extension` (pages) for the dispatcher page only, `admin-extension-server`; `virtual.d.ts`, stubs and contract constants follow; a text assertion that `AdminNav` never imports the pages module. | 271-02 interface; 271-03 truth 1, Task 1; 271-04 Task 2, T-271-27 |
| **W-10** | Guarded depth: `NoTruncation`; members of every exported `*Props` type (each re-exported component's props) and of the writer methods the contract names (`listMyProjects`, `listPendingTasksAcross`); other writer methods documented as usable but unguarded; named refusal when `.svelte-kit/tsconfig.json` is missing (guard runs after `yarn typecheck`); in-memory `readFile` override for type-level controls; negative controls for a renamed component prop and a changed writer parameter. | 271-08 truths 2–3, 6, interface, Task 1 |
| **W-11** | `$extension` adds `Button`, `Input`, `Select`, `Icon`, `Loading`, `AdminDialog`, `ConfirmDialog` and each `*Props` type; `ALLOWED_FRAMEWORK_IMPORTS` (`svelte`, `svelte/*`, `$app/*`, `@sveltejs/kit`) in the contract; no package can be added; fixture allowlist widened, `ping` form uses `enhance` and `Button`; A1 check includes `$app/forms`. | 271-02 truths 2–3, Task 1; 271-08 Task 2; 271-09 truths 4–5 |
| **W-12** | `.github/README.md` and `.github/upstream.conf` (and the two sync scripts) in the upstream-only reservations and the collision rule; `infra/envs/<name>/**` and `.planning/workstreams/<name>/**` stated as unguarded per-downstream names. | 271-01 constraints; 271-08 truth 4, Task 2; 271-12 Task 1 grep; CONTEXT D-02 |
| **W-13** | Documented write route: update of `app_settings.settings` through the caller's client under RLS (`project.edit_app_settings`, editors included), replacing only `ext` of the value read, guarded by the `updated_at` read; public; no writer added (a jsonb-merge write would need an RPC; `merge_jsonb_column` is a test helper). | 271-06 truth 3, Task 1; 271-08 Task 2; CONTEXT D-12 |
| **W-14** | Old 271-01 (24 files) split: 271-01 (9 files), 271-02 (10), 271-03 (8). 271-04 stays at 16 and 271-09 is at 17 (seven of them small message JSON files), accepted and noted in 271-09. All cross-references, waves, `depends_on`, commit prefixes, SUMMARY paths and run-directory names renumbered. | all plans; ROADMAP; OPERATOR-ROUND change lines; VALIDATION; PATTERNS |
| **I-01** | No change: `271-full-consent-free` stays (the route list changes); no other targeted run. | 271-12 |
| **I-02** | `build` and `node_modules` reserved (`ADMIN_RESERVED_PAGE_NAMES`), refused by scanner and matcher. | 271-02; 271-04 Task 1 |
| **I-03** | Contract states `hrefFor` answers unprefixed `/admin/<id>` on purpose. | 271-08 Task 2; CONTEXT D-08 |
| **I-04** | Contract states the `default`-action refusal surfaces as a 500 in `vite dev`, refused by the build's analyse step. | 271-08 Task 2; CONTEXT D-05 |
| **I-05** | `instanceDir` refuses a directory outside the repository root; scratch overlays live inside the repository. | 271-01 truth 1, Task 1, constraints, T-271-25 |
| **I-06** | Anchored grep (`\bphase 271\b`, `\bSEAM-0`, `\bD-[0-9]{2}\b`, `\b271-[0-9]{2}\b`). | 271-11 Task 1 acceptance; 271-08 Task 2 acceptance |

Kept: every other operator-round answer at ★; the operator's E2E ruling (no targeted runs; the new spec red then green in its own project run; one full run at the close plus the opt-in and consent-free runs); no plan edits CLAUDE.md or touches the downstream repository.
