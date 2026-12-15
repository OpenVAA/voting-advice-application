# Phase 256: Operator Rulings Follow-ups - Research (brief)

**Researched:** 2026-12-15, at `ceaa24c27`
**Scope:** only what the four plans need beyond the todos; measured in the checkout, `node_modules` and the npm registry.

## 1. Inlang plugins (item 1)

> **Revision (2026-12-15).** The operator ruled vendoring (CONTEXT D-01c) and the bundles' place beside `project.inlang/` (D-18), with a provenance record (D-19). The findings on the SDK's local-path loading, its resolution base, the bundles' self-containment and hashes, and the texts that name the CDN still apply. The hoisting, declared-dependency, dedupe-hazard and age-gate findings below belong to the superseded option (b) and drive no task. `project.inlang/.gitignore` is `*` / `!settings.json` (written by the SDK), which is why D-18 keeps the bundles out of that directory.

- **The SDK accepts a local path.** `@inlang/sdk` 3.0.6 (`node_modules/@inlang/sdk/dist/project/loadProjectFromDirectory.js`, `importLocalPlugins`) skips every `modules` entry that starts with `http` and, for any other, reads the file as UTF-8 and imports it as a `data:application/javascript,` URL. `loadProjectInMemory`'s own `importPlugins` then fails to `fetch` the relative entry, and `filterLocalPluginImportErrors` drops that error. Both Paraglide paths go through `loadProjectFromDirectory`: `compile()` (`@inlang/paraglide-js` 2.25.4 `dist/compiler/compile.js:36`) and the Vite plugin, which calls `compile()` (`dist/bundler-plugins/unplugin.js:258`). The plan's first task confirms it by running.
- **The base of a local path is the project's parent.** `absolutePathFromProject(projectPath, file)` resolves against `dirname(projectPath)`: `apps/frontend/` for `./project.inlang`, `apps/frontend/.instance/` for the generated instance project. `instanceInlangProject` (`apps/frontend/scripts/i18n/instanceMessages.ts:41-65`) already rebases `pathPattern` for that reason (its comment says so) and copies `modules` unchanged, which is right only for URLs. It must rebase local `modules` entries too.
- **The bundles are self-contained.** `dist/index.js` of `@inlang/plugin-message-format` 4.6.4 (170,540 B) and `@inlang/plugin-m-function-matcher` 2.4.6 (846,090 B) have no `import` statement, and their SHA-256 (`e0759894…d704`, `0c15be7f…2d65`) equals the two files in `apps/frontend/project.inlang/cache/plugins/`, so the CDN's `@4` and `@2` serve these versions today.
- **Hoisting** (option (b) only, superseded by D-01c; kept as the record). With `nodeLinker: node-modules`, a frontend devDependency is normally hoisted to the root `node_modules`, so the entry is likely `../../node_modules/@inlang/plugin-message-format/dist/index.js` relative to `apps/frontend/`. The executor reads where yarn placed each package; the guard test asserts it.
- **Declared dependencies (never loaded, but installed):**

| Package | Version (latest) | Published | Declared dependencies |
|---------|------------------|-----------|-----------------------|
| `@inlang/plugin-message-format` | 4.6.4 (4.6.3) | 2026-12-08 22:35 UTC (2026-12-03) | `@inlang/sdk` 4.3.2 (4.3.1), `@sinclair/typebox ^0.31.17` |
| `@inlang/plugin-m-function-matcher` | 2.4.6 (2.4.5) | 2026-12-08 22:37 UTC (2026-12-03) | `svelte ^5.57.2`, `@inlang/sdk` 4.3.2 (4.3.1), `@babel/parser ^7.28.5` |
| `@inlang/sdk` | 4.3.2 | 2026-12-08 22:35 UTC | `uuid ^14.0.0`, `kysely ^0.28.12`, `@lix-js/sdk` 0.20.1, `@sinclair/typebox ^0.31.17` |
| `@lix-js/sdk` | 0.20.1 | 2026-10-13 | `fflate ^0.8.3`, `binaryen` 130.0.0 (96.5 MB unpacked), `@bytecodealliance/jco-transpile` 0.13.0 (6.9 MB; pulls `oxc-minify`, two `preview*-shim`s) |

  Already in the lock under the same descriptors: `@sinclair/typebox ^0.31.17`, `uuid ^14.0.0`, `kysely ^0.28.12`, `fflate ^0.8.3`. New: `@inlang/sdk` 4.3.x beside 3.0.6, `@lix-js/sdk` 0.20.1 beside 0.17.0, `binaryen`, `jco-transpile` and its closure, `@babel/parser` 7.x and `@babel/types`. **Dedupe hazard:** the lock resolves `svelte@npm:^5.57.1` to 5.57.1; `^5.57.2` would resolve to a newer svelte (5.60.2 under the gate today) and `yarn dedupe --check` would then report `^5.57.1` as dedupable, i.e. ask to bump the app's svelte. Per CONTEXT D-13 a parent-scoped `resolutions` entry in the root `package.json` pins the plugin's svelte back to the app's resolution instead.
- **Age gate:** 4.6.4, 2.4.6 and `@inlang/sdk` 4.3.2 pass `npmMinimalAgeGate: 7d` from about 2026-12-15 22:37 UTC; before that yarn admits 4.6.3, 2.4.5 and 4.3.1.
- **Turbo.** `apps/frontend/turbo.json` hashes `$TURBO_DEFAULT$`, the git-tracked files of `apps/frontend/`. Under D-01c/D-18 the vendored bundles are tracked files under `apps/frontend/i18n-plugins/`, so they are keys of the `@openvaa/frontend#build` task's `inputs` in `turbo run build --dry=json`, and `turboBuildInputsGate.test.ts` (whose "hashes every file git tracks" case covers them generically) gains a case that names them. The devDependency route would have covered them through `hashOfExternalDependencies`; that is not the proof now.
- **Texts that name the CDN:** `apps/frontend/scripts/i18n/assertCompiledMessages.ts:21,34-35` (TSDoc and the error's remedy: "Make the plugin URLs reachable, or restore a populated … cache"), its test (`:9-10` the URLs, `:70` expects `project.inlang/cache`), and `.claude/cloud-environment/README.md:15` (`cdn.jsdelivr.net` allowed for "Paraglide's inlang plugins"). `tests/tests/specs/visual/visual-regression.spec.ts:71` names jsDelivr for `@fontsource` fonts, unrelated.
- **Offline recipe (254-05):** for the one process only, `HTTPS_PROXY`, `https_proxy`, `HTTP_PROXY`, `http_proxy` and `GLOBAL_AGENT_HTTPS_PROXY` set to `http://127.0.0.1:1` (`NODE_USE_ENV_PROXY=1` is already set, so Node's `fetch` honours them); `apps/frontend/project.inlang/cache` moved to the scratchpad and moved back afterwards. The host proxy and `/root/.ccr` are never touched.

## 2. getLinkText (item 2)

- Today: `apps/frontend/src/lib/utils/linkText.ts` (`tldts` `getDomainWithoutSuffix` with `allowPrivateDomains: true`, then `punycode/punycode.js` `toUnicode`), its test `linkText.test.ts` (8 cases), `InfoAnswer.svelte` loads it in `{#await import('#lib/utils/linkText.ts') then { getLinkText }}` (line 95) and passes it to `formatLinkListItem` as a second parameter (TSDoc at line 43); `InfoAnswer.svelte.test.ts` awaits it through a `renderLinks` helper. The lazy-load commit is `ceb691e25`; `git show ceb691e25` is the inverse of most of the InfoAnswer change.
- `tldts` users: only `linkText.ts` in the frontend. `yarn why tldts`: `@openvaa/frontend` and `tough-cookie` 6.0.2, both through `tldts@npm:^7.0.5`, so removing the frontend's line leaves the lock entry (and `tldts-core`) in place and removes only the workspace's `tldts: "npm:^7.0.5"` line.
- Bundle baseline from `254-08-SUMMARY.md` § Bundle (client JS+CSS of `apps/frontend/build/client`, `gzip -9`): before `f431e8d7a` total 2,603,587 raw / 798,058 gzip, the chunk holding `links.ts` 518 / 361; lazy (`ceb691e25`) total 2,869,602 / 910,980, the parser chunk 265,585 / 112,736 (dynamic), 0 of 204 route closures holding it. Commits after 254-08 changed served code (254-10, 254-11), so the after-figure is compared with the base build of this plan minus the parser chunk, and with 798,058 as the historic reference.
- No template or spec seeds a `linkList` answer, so the SSR proof is a unit case (CONTEXT, Claude's Discretion). No frontend test imports `svelte/server` yet.
- `InfoAnswer` is rendered by `EntityCard.svelte` and `EntityInfo.svelte`: voter results, entity details and the contestant preview. Specs that drive those routes include `voter-journey`, `voter-journey-mobile`, `voter-results-redraw`, `voter-alliance`, `voter-nominations`, `voter-prefs-tracking`, `cold-entry-dataroot`, `a11y-smoke`, `contestant-a11y` and several perm specs, which span the dependency chain; 254-08 covered them with one `perm-closed-project` run (all 139 projects, 53.0 min).

## 3. Demo election name (item 3)

- `packages/dev-seed/src/templates/default.ts:49-52`: `name: { en: 'OpenVAA Demo Parliamentary Election 2026' }`, `short_name: { en: 'Demo 2026' }`, `election_date: SEED_ELECTION_DATE` (`'2027-06-15'`, exported from `packages/dev-seed/src/ctx.ts`).
- Nothing else quotes the name: `git grep "Demo Parliamentary\|Demo 2026" -- ':!.planning'` finds only `default.ts`. No gate E2E project seeds `default` (only the excluded `@probe` spec `defaultTemplateResults.probe.spec.ts`, which reads no election name), so the plan makes no E2E run (D-09), with that reason.

## 4. Embedding spike (item 4)

- No `X-Frame-Options` or CSP is set by the app (`grep` of `apps/frontend/src`, `kit.config.js`, `vite.config.ts`; the only hit is Paraglide's generated `server.js` reading a CSP header) or by `infra/` (no `frame-ancestors` or response-headers policy in the Terraform).
- Cookie attributes the app writes: `sameSite: 'lax'` in `src/lib/cookies/index.ts:45` (`OIDC_FLOW_COOKIE_OPTIONS`), `src/lib/server/auth/mailedLink.ts:84`, `src/lib/server/auth/logoutDeadline.ts:32` and `src/lib/auth/logoutDeadline.ts:19` (written by `document.cookie`). The Supabase session cookies are written by `@supabase/ssr` (`src/lib/supabase/universal.ts`, `browser.ts`, the server cookie adapter) with that library's defaults unless the adapter overrides them; the executor reads the attributes off a real `Set-Cookie` / `document.cookie` write rather than assuming them. The locale is resolved by Paraglide's `url` strategy first, then its cookie.
- Voter state in Web Storage: `src/lib/contexts/voter/answerState.svelte.ts`, `voterContext.svelte.ts`, `src/lib/contexts/utils/persistedState.svelte.ts`, `src/lib/contexts/app/appContext.svelte.ts`. The executor reads the key names there.
- Chromium build: `/opt/pw-browsers/chromium-1243` (and `chromium_headless_shell-1243`), driven by the repo's `@playwright/test`. No Firefox or WebKit build is installed, and `playwright install` is not run.
- Three distinct sites on loopback: `127.0.0.1`, `localhost` and `127.0.0.2` (an IP host is its own site; ports do not make a different site).
- The confirm page's inline script (`apps/frontend/src/routes/auth/confirm/earlySubmitGuard.ts`, the todo's 2026-12-14 note) matters only for a policy with `script-src`; a CSP that holds only `frame-ancestors` does not restrict scripts, which the spike checks.

## 5. Package Legitimacy Audit

| Package | Version | Source checked | Verdict | Note |
|---------|---------|----------------|---------|------|
| `@inlang/plugin-message-format` | 4.6.4 or 4.6.3 | registry.npmjs.org (maintainer `ernest-general-translation`, published by GitHub Actions, repo `generaltranslation/inlang`) | VERIFIED | Same `@inlang` scope and maintainer as `@inlang/paraglide-js` and `@inlang/sdk`, which the frontend already installs; the build already executes this exact code from the CDN (SHA-256 equal). The scope's repository moved from `opral` to `generaltranslation` for all its packages. |
| `@inlang/plugin-m-function-matcher` | 2.4.6 or 2.4.5 | as above | VERIFIED | As above. |
| `@inlang/sdk` | 4.3.2 or 4.3.1 (transitive) | as above | VERIFIED | The frontend already depends on 3.0.6 from the same scope. |
| `@lix-js/sdk` | 0.20.1 (transitive) | registry | VERIFIED | 0.17.0 already locked. |
| `binaryen`, `@bytecodealliance/jco-transpile`, `oxc-minify`, `@bytecodealliance/preview2-shim`, `@bytecodealliance/preview3-shim`, `@babel/parser`, `@babel/types` | transitive | registry (well-known publishers: WebAssembly/binaryen, Bytecode Alliance, oxc-project, Babel) | VERIFIED | Installed, never executed by the build. |

None is `[ASSUMED]`, `[SUS]` or `[SLOP]`, so no legitimacy checkpoint. The executor re-reads each resolved version's publish date against the gate after `yarn install` and records it. **Revision (D-01c):** the operator ruled vendoring, so this phase installs none of these packages; the audit is kept as the record of option (b). The two bundles are the same code the build already ran from the CDN, pinned by SHA-256 in `PROVENANCE.json` (D-19).

## 6. Overlap with the parallel branches (D-12, at `ceaa24c27`)

`git diff --name-only origin/akita-ship-wip...origin/<branch>` with akita at `d44345391`:

| File | v2.20 `feat/voter-production-readiness` (`4b62e03f2`) | v2.21 `feat/admin-content-editing` (`06ed76e2d`) | `feat/multi-tenant-foundations` (`4a95dcd7c`) | Plan |
|------|---|---|---|---|
| `apps/frontend/package.json` | yes (adds `axe-core`) | - | - | 02 only |
| `yarn.lock` | yes | - | - | 02 only |
| `package.json` (root) | yes (a `lint:check` assert) | yes | yes | none (D-01c: no `resolutions` entry) |
| `apps/frontend/project.inlang/settings.json` | - | yes (`pathPattern` lines only) | yes (`pathPattern` line only) | 01 (the `modules` lines, a different hunk) |
| `apps/frontend/src/lib/components/infoAnswer/InfoAnswer.svelte` and `.svelte.test.ts` | yes (41 and 86 lines) | - | - | 02 |
| InfoAnswer's generated docs page | yes | - | - | 02 |
| `packages/dev-seed/src/templates/default.ts` | yes (16 lines; not the name lines) | - | - | 03 |
| `packages/dev-seed/tests/templates/default.test.ts` | yes (134 lines) | - | - | 03 (put the new case in its own file to avoid it) |
| `.prettierignore` | - | - | yes | 01 (one appended line, D-19) |
| `apps/frontend/eslint.config.mjs`, `scripts/assert-comment-hygiene.mjs`, `scripts/report-planning-refs.mjs`, `packages/dev-seed/tests/turboBuildInputsGate.test.ts`, `apps/frontend/scripts/i18n/*`, `apps/frontend/tsconfig.json`, `.claude/cloud-environment/README.md`, `apps/frontend/i18n-plugins/` | - | - | - | 01 (measured at revision with the local `origin/*` refs; re-measured after `git fetch` by the plan) |

Each plan re-measures after fetching and records the result in its SUMMARY's restack note.

## 7. Validation Architecture

- Unit: `yarn workspace @openvaa/frontend test:unit` (filters are not applied through `yarn workspace … test:unit -- <filter>`; 254-05 found the whole suite runs, so expect it, or run `npx vitest run <file>` from `apps/frontend`), `yarn workspace @openvaa/dev-seed test:unit`, `yarn workspace @openvaa/frontend check`.
- Build proofs: the offline compile and build (§ 1), `yarn workspace @openvaa/dev-seed test:unit turboBuildInputsGate`, `yarn install --immutable`, `yarn dedupe --check`.
- E2E: targeted runs per CONTEXT D-08..D-10; the full run `256-final` per D-11.
- Spike: no test; its evidence is the harness output recorded in the spike note.
