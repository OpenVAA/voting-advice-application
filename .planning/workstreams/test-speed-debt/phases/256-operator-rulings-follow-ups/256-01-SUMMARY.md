---
phase: 256-operator-rulings-follow-ups
plan: 01
subsystem: frontend i18n build (inlang / Paraglide), repository gates
tags: [inlang, paraglide, vendoring, provenance, offline-build, turbo, red-first]
requires:
  - phase: 254
    plan: 05
    provides: "assertCompiledMessages and the offline reproduction recipe (the 95-byte empty index)"
provides:
  - "apps/frontend/i18n-plugins/: the two inlang plugin bundles, byte-identical to jsDelivr at 4.6.4 and 2.4.6, with PROVENANCE.json"
  - "project.inlang/settings.json modules pointing at the vendored bundles"
  - "scripts/i18n/inlangModules.test.ts: the local / tracked / hash-pinned guard"
  - "instanceInlangProject rebases local modules entries; assertCompiledMessages gives the git-restore remedy for local modules"
  - "turboBuildInputsGate case: the bundles are @openvaa/frontend#build inputs"
affects: [256-02, 256-05]
tech-stack:
  added: []
  patterns:
    - "third-party build output vendored by hash with a provenance record and a guard test, excluded from every repo tool by each tool's named mechanism"
key-files:
  created:
    - apps/frontend/i18n-plugins/plugin-message-format.js
    - apps/frontend/i18n-plugins/plugin-m-function-matcher.js
    - apps/frontend/i18n-plugins/PROVENANCE.json
    - apps/frontend/scripts/i18n/inlangModules.test.ts
    - .planning/workstreams/test-speed-debt/phases/256-operator-rulings-follow-ups/deferred-items.md
  modified:
    - apps/frontend/project.inlang/settings.json
    - apps/frontend/tsconfig.json
    - apps/frontend/eslint.config.mjs
    - .prettierignore
    - scripts/assert-comment-hygiene.mjs
    - scripts/report-planning-refs.mjs
    - apps/frontend/scripts/i18n/instanceMessages.ts
    - apps/frontend/scripts/i18n/instanceMessages.test.ts
    - apps/frontend/scripts/i18n/assertCompiledMessages.ts
    - apps/frontend/scripts/i18n/assertCompiledMessages.test.ts
    - .claude/cloud-environment/README.md
    - packages/dev-seed/tests/turboBuildInputsGate.test.ts
    - .planning/todos/pending/2026-12-15-inlang-plugins-without-the-cdn.md
key-decisions:
  - "D-18 placement held: the SDK loads ./i18n-plugins/ bundles (relative to apps/frontend/) and leaves them byte-unchanged; the project.inlang/plugins/ fallback was not taken"
  - "Bundles verified against jsDelivr at the exact versions (verified_against: jsdelivr); the tarball route was not needed"
  - "assertCompiledMessages picks its remedy by whether the project's modules are local (git restore + PROVENANCE.json) or URLs (CDN / cache remedy)"
  - "The byte-identity proof compares outputs compiled under the same project path string, because Paraglide's README.md records it ('Compiled from: …'); compared that way there is no exception"
  - "cdn.jsdelivr.net removed from the cloud environment's allowed hosts: nothing else in the repo fetches from it"
requirements-completed: [SC-1, SC-5, SC-6]
e2e_test_delta: 0
metrics:
  duration: "about 75 min"
  completed: 2026-12-15
---

# Phase 256 Plan 01: Vendored inlang plugins Summary

**The inlang plugins load from two vendored, git-tracked bundles in `apps/frontend/i18n-plugins/` (jsDelivr's `@inlang/plugin-message-format` 4.6.4 and `@inlang/plugin-m-function-matcher` 2.4.6, byte for byte, pinned by SHA-256 in `PROVENANCE.json` and a guard test); with the CDN unreachable and no cache, `paraglide:compile` and `vite build` exit 0 and produce output byte-identical to the online CDN compile, the instance project resolves the same files, Turbo hashes them, and no dependency was added.**

## Tasks

| Task | Name | Commits |
|------|------|---------|
| 1 | Confirm the layout, vendor with provenance, point modules at the bundles | `126ff7e64` (red), `64f833a20` (green) |
| 2 | Instance rebasing of local modules; the guard's git-restore remedy | `8ee44d394` (red), `9853f7fc3` (green) |
| 3 | Offline proofs with control, Turbo gate case, targeted run, restack note | `43f50c46f` (gate case), plus the docs commit |

## Task 1

**Scratch layout check (before any repo change).** `/tmp/claude-0/s/265529498115/scratchpad/256-01/layout/` held `project.inlang/settings.json` (pathPatterns absolute, `modules` `./i18n-plugins/…`) and a sibling `i18n-plugins/` with the two cached bundles. Paraglide 2.25.4 `compile()` under the offline environment (below): exit 0, no `PluginImportError`, `messages/_index.js` 1206 exports. Both bundles' SHA-256 unchanged before and after (`e0759894…d704`, `0c15be7f…2d65`). The SDK wrote only `project.inlang/.gitignore`, `.meta.json`, `README.md` and `.lix/README.md`, nothing under `i18n-plugins/`, and no `cache/`. The Vite plugin goes through the same `compile()` (`unplugin.js:258`); the offline `vite build` below is its proof. D-18 holds; no fallback.

**Guard red.** `inlangModules.test.ts`, 5 cases; red against the URLs, first failure: `AssertionError: https://cdn.jsdelivr.net/npm/@inlang/plugin-message-format@4/dist/index.js: expected 'https://cdn.jsdelivr.net/npm/@inlang/…' not to match /^[a-z][a-z0-9+.-]*:/i` (the other four: the URL resolved to a non-existent file, and `PROVENANCE.json` ENOENT).

**Vendoring.** Both exact-version jsDelivr URLs fetched into an empty scratch directory: 170,540 B / `e075989468c5ce0820ac0030044a645a3c979987348b1657b8af6d716b6ad704` and 846,090 B / `0c15be7f8f267e645bc82d2f81cd0371efabd2908cb5a04140da6345f06a2d65`, equal to the fixed values and to the cached copies. Copied, `PROVENANCE.json` written (`verified_against: jsdelivr`), `modules` changed (only those two lines of `settings.json`). All three files tracked, none ignored.

**Tools.** ESLint `ignores` gets `'i18n-plugins/**'`; `.prettierignore` gets `apps/frontend/i18n-plugins/*.js` (`PROVENANCE.json` stays formatted, `prettier --check` clean); both `VENDORED_EXCLUSIONS` maps name the two bundles with the reason, and the hygiene docblock now says four files and why. Results: `yarn assert:comment-hygiene` 0 violations (it reported 1117 on the bundles before the exclusion), `--self-test` passed, `yarn report:planning-refs` 0 findings before and after (2969 files scanned before the bundles were staged, 2969 after the exclusion; excluded by name 2 → 4), `scripts/tests/reportPlanningRefs.test.ts` 4/4. `yarn workspace @openvaa/frontend lint` exit 0 (one pre-existing warning in `IdentityProviderGate.svelte.test.ts`, untouched). Full `yarn lint:check` exit 0; no other assert reads the bundles. `.dockerignore` does not name the directory. Guard green, 5/5.

## Task 2

Red: 3 new cases (instance rebasing to `../i18n-plugins/…` with a URL entry kept in place and order kept; each rebased entry resolves to the original file; the local-modules error names the files, "vendored plugin bundles are missing or unreadable", `git restore --source=HEAD -- apps/frontend/i18n-plugins/` and `PROVENANCE.json`, and not the CDN remedy). The URL-module case now also pins "Make the plugin URLs reachable". Green: `scripts/i18n/` 45/45. `yarn workspace @openvaa/frontend check`: 0 errors, 0 warnings. Frontend unit suite 12267 passed, 33 skipped (460 files).

End-to-end instance layout: a scratch repo (`instance-repo/`) with `instance/messages/en.json` overriding `common.back` and a copy of `apps/frontend` (`i18n-plugins/`, `messages/`, `project.inlang/settings.json`); `instanceInlangProject` returned `./.instance/project.inlang` with `modules` `../i18n-plugins/plugin-message-format.js`, `../i18n-plugins/plugin-m-function-matcher.js`, each resolving to a file whose SHA-256 matches the record.

`.claude/cloud-environment/README.md`: the `cdn.jsdelivr.net` allowed host is removed. Nothing else in the repo fetches from it; the only other mention, in `visual-regression.spec.ts`, guards against an `@fontsource` request to it.

## Task 3: offline proofs

**Offline environment (one definition, every offline step):** `/tmp/claude-0/s/265529498115/scratchpad/256-01/offline.sh` sets `HTTPS_PROXY`, `https_proxy`, `HTTP_PROXY`, `http_proxy`, `GLOBAL_AGENT_HTTPS_PROXY` to `http://127.0.0.1:1` (and `NODE_USE_ENV_PROXY=1`) for the one process; the host proxy and `/root/.ccr` untouched; `apps/frontend/project.inlang/cache` moved to the scratchpad for the duration.

**Control (held):** (a) the `fetch` of the 4.6.4 jsDelivr URL failed (exit 0 of the control script); (b) the old URL settings (ceaa24c27), no cache, compiled offline: exit 0, `PluginImportError … fetch failed`, `messages/_index.js` **95 B**, 0 exports, SHA-256 `d56d9b54…` (the 254-05 value).

**Reference (online, old settings, cache present)** and **new (offline, new settings)**, tree hash = `sha256` over sorted relative paths and contents:

| Project path given | Structure | Reference (online, CDN settings) | New (offline, vendored) | Equal |
|---|---|---|---|---|
| `./project.inlang` | message-modules | 1215 files `d7d60d19…cacce6` | 1215 files `d7d60d19…cacce6` | yes |
| `./project.inlang` | locale-modules | 15 files `2eec358c…b2a7` | 15 files `2eec358c…b2a7` | yes |
| absolute `apps/frontend/project.inlang` | message-modules | 1215 files `8ae975ed…a1ee` | 1215 files `8ae975ed…a1ee` | yes |
| absolute `apps/frontend/project.inlang` | locale-modules | 15 files `e04bd63e…31b5` | 15 files `e04bd63e…31b5` | yes |

Paraglide's generated `README.md` records the project path as given ("Compiled from: …"), so outputs are compared at the same path string: `paraglide:compile` passes `./project.inlang`, the Vite plugin an absolute path. For the absolute row the reference was compiled from the old `settings.json` written temporarily into the checkout and restored with `git checkout` right after (the working tree was clean again).

- `yarn workspace @openvaa/frontend paraglide:compile` offline: exit 0, no `PluginImportError`/`fetch failed`, `src/lib/paraglide` = `d7d60d19…` (identical to the reference).
- `yarn workspace @openvaa/frontend build` offline: exit 0 (14.8 s), no `PluginImportError`/`fetch failed`, `src/lib/paraglide` = `8ae975ed…` (identical to the absolute-path reference).
- Instance project offline (`./.instance/project.inlang` in the scratch repo): exit 0, no warning, 1206 exports, `common_back.js` carries the override. It took 245 s; see Deferred Issues (pre-existing, not caused by the vendoring).
- Both bundles' SHA-256 unchanged after all compiles (checkout and scratch copies).
- Cache: the SDK did not write `cache/plugins/` for local modules. The online `turbo --force` build wrote `cache/paraglide-js/4997e845335d3f8b.json` (Paraglide's own compile cache, ignored by git); it was moved aside to the scratchpad and the original cache moved back. `git status --porcelain` was clean apart from this plan's files.

**Turbo.** New `turboBuildInputsGate` case: each `modules` entry must match `^\./i18n-plugins/[^/]+\.js$` and be a key of `@openvaa/frontend#build`'s `inputs`; 15/15. Dry run (`dry.json`), `inputs` under `i18n-plugins/`:

| Input | Hash (git blob) |
|---|---|
| `i18n-plugins/PROVENANCE.json` | `20acc5321b0a3c5a3597cb3bba210af20c82bfbf` |
| `i18n-plugins/plugin-m-function-matcher.js` | `48d09fbdd63027e15fc539a1b1965a4fe2b7f655` |
| `i18n-plugins/plugin-message-format.js` | `2145922878954dc7578fb8768ba93f33263d3275` |

`yarn turbo run build --filter=@openvaa/frontend --force`: 11/11 tasks, 0 cached, exit 0.

**No manifest change:** `git diff --quiet ceaa24c27 -- yarn.lock package.json apps/frontend/package.json` holds.

## E2E

**Dev server.** `vite.config.ts` and `paraglide.options.ts` are unchanged since `ceaa24c27`; the serve-mode plugin list resolved with `resolveConfig(…, 'serve')` at the tip is the same 53 names 254-05 recorded. The run's dev server compiled from the vendored bundles: 0 `PluginImportError`/`fetch failed`/`jsdelivr` lines in its `devserver.log`. The served code is unchanged (the compiled output is byte-identical), so one `voter-locale-prefix` run covers the plan (D-08).

| Run | Wrapper exit | Void | Total | Passed | Failed | Flaky | Skipped | Did not run |
|---|---|---|---|---|---|---|---|---|
| `tests/e2e-runs/256-01-voter-locale-prefix` | 0 | no | 5 | 5 | 0 | 0 | 0 | 0 |

Per project against `255-final`: `data-setup-base` 1 (1), `data-teardown-base` 1 (1), `voter-locale-prefix` 3 (3); deltas 0. Titles (project, file, describe path, title) equal to `255-final`'s for these three projects, 5 of 5. No superseded or `x-` run directory. `e2e_test_delta: 0`; the running expectation stays 1034 in 139 projects.

## Restack note

Overlap measured after `git fetch` of the four refs (`origin/akita-ship-wip` `d44345391`, v2.20 `dbb0f7a02`, v2.21 `b127ddce2`, multi-tenant `ef1a9f4cc`) with `git diff --name-only origin/akita-ship-wip...origin/<branch>` over every file this plan changed:

| File | v2.20 | v2.21 | multi-tenant |
|---|---|---|---|
| `apps/frontend/project.inlang/settings.json` | – | yes (`pathPattern` lines only) | yes (`pathPattern` lines only) |
| `apps/frontend/tsconfig.json` | yes (adds `_shared/mailBranding.ts`, `escapeHtml.ts`, `guards.ts`) | – | yes (adds the two `assertCompiledMessages` lines) |
| `.prettierignore` | – | – | yes (adds `infra/scripts/*.sql` names) |
| `apps/frontend/scripts/i18n/assertCompiledMessages.ts`, `.test.ts` | – | – | yes (adds both files, byte-equal to this branch's versions at `ceaa24c27`) |
| `apps/frontend/eslint.config.mjs`, `scripts/assert-comment-hygiene.mjs`, `scripts/report-planning-refs.mjs`, `packages/dev-seed/tests/turboBuildInputsGate.test.ts`, `instanceMessages.ts`, `instanceMessages.test.ts`, `inlangModules.test.ts`, `.claude/cloud-environment/README.md`, `apps/frontend/i18n-plugins/` | – | – | – |

What a restack must redo:
- `settings.json`: re-apply only the `modules` hunk (the two `https://cdn.jsdelivr.net/…@4|@2/dist/index.js` lines become `./i18n-plugins/plugin-message-format.js` and `./i18n-plugins/plugin-m-function-matcher.js`); keep the other branch's `pathPattern` lines.
- `tsconfig.json`: keep both sides' `include` additions; this plan adds `"scripts/i18n/inlangModules.test.ts"` after `assertCompiledMessages.test.ts`.
- `.prettierignore`: re-apply the two lines after `apps/frontend/project.inlang/` (the comment and `apps/frontend/i18n-plugins/*.js`).
- `assertCompiledMessages.ts` / `.test.ts`: multi-tenant adds the files with the `ceaa24c27` content (an add/add); take this branch's version.
- The new tracked directory `apps/frontend/i18n-plugins/` comes along unchanged.
- No `yarn install` or `yarn dedupe --check` is needed (no manifest change).
- After a restack, re-run `npx vitest run scripts/i18n/` in `apps/frontend` (the guard included), `yarn workspace @openvaa/frontend lint`, `yarn assert:comment-hygiene`, `yarn report:planning-refs` and `yarn workspace @openvaa/dev-seed test:unit turboBuildInputsGate`.

## Deviations from Plan

1. **[Rule 1 - proof method] Byte-identity compared at the same project path string.** The first comparison of the build's `src/lib/paraglide` with the step-1 reference differed in `README.md` only, on the line "Compiled from: `…`", which records the project path as given (the Vite plugin passes it absolute, the scratch reference relative). Rather than accept an exception, the reference was recompiled at both path strings (relative from its own cwd, and absolute at the checkout's `project.inlang` with the old settings written in temporarily and restored). Every comparison is then byte-identical, with no exception.
2. **[Rule 2] The URL-module case of `assertCompiledMessages.test.ts` now also pins "Make the plugin URLs reachable"**, so the two remedies are each pinned on their branch.

No `[Rule 4]` decisions; no fallback taken; no auth gates.

## Deferred Issues

- An instance message that overrides a frontend key makes the Paraglide compile of the generated instance project take minutes (245 s in the scratch check against 1.5 s for the base project). Pre-existing: the same layout with the old URL modules was still running at a 60 s limit, and an empty instance file compiles in 1 s. Logged in `deferred-items.md` with the measurements.

## Known Stubs

None.

## Self-Check: PASSED

- Files found: the two bundles, `PROVENANCE.json`, `inlangModules.test.ts`, `deferred-items.md`.
- Commits found: `126ff7e64`, `64f833a20`, `8ee44d394`, `9853f7fc3`, `43f50c46f`.
- The three task verify blocks re-run after the last code commit: all pass.
