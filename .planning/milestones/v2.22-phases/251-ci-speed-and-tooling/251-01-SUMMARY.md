---
phase: 251-ci-speed-and-tooling
plan: 01
subsystem: tooling / ci
tags: [hygiene, lockfile, dedupe, ci, tsbuildinfo, cross-spawn]
requires: []
provides:
  - "yarn dedupe --check gate in main.yaml frontend-and-shared-module-validation"
  - "scripts/tests/mainWorkflowGates.test.ts with a reusable jobSteps(job) helper for later 251 plans"
  - "deduplicated lockfile (final lockfile for the rest of phase 251)"
affects: [yarn.lock, .github/workflows/main.yaml]
tech-stack:
  added: []
  patterns: ["line-based workflow step parsing in wiring tests (no YAML parser in the scripts workspace)"]
key-files:
  created:
    - scripts/tests/mainWorkflowGates.test.ts
  modified:
    - .gitignore
    - apps/frontend/tsconfig.json
    - apps/docs/tsconfig.json
    - packages/supabase-types/tsconfig.json
    - packages/README.md
    - package.json
    - apps/docs/package.json
    - apps/docs/vite.config.ts
    - .yarnrc.yml
    - yarn.lock
    - .github/workflows/main.yaml
    - .planning/workstreams/deployment/STATE.md
    - .planning/workstreams/deployment/v2.17-MILESTONE-AUDIT.md
  removed-from-index:
    - .bg-shell/manifest.json
decisions:
  - "Docs keeps its Vitest `server` project (48 tests); only the empty browser `client` project went"
  - "The dedupe step sits directly after the install, before `yarn build`, so a duplicate fails fast"
metrics:
  duration: ~35 min
  completed: 2026-12-13
  tasks: 3
  commits: 7
requirements-completed: [SC-4, SC-5]
---

# Phase 251 Plan 01: Repository hygiene and the lockfile dedupe gate Summary

`.bg-shell/` is no longer tracked. Three workspaces write their tsbuildinfo into ignored directories. The root `glob` and the docs browser test project are gone. The lockfile is deduplicated, and `yarn dedupe --check` in the CI lint job keeps it that way, with a wiring test that was red first. The cross-spawn waiver is closed.

## Commits

| Task | Commit | What |
| ---- | ------ | ---- |
| 1 | fe014db21 | cross-spawn waiver marked resolved in the two deployment records |
| 1 | 030b620ea | `.bg-shell/` ignored, `manifest.json` untracked |
| 1 | 60417cecc | `tsBuildInfoFile` in apps/frontend, apps/docs, packages/supabase-types (+ README divergence line) |
| 2 | 52a359127 | root `glob` and docs `client` project / `@vitest/browser-playwright` removed, lockfile updated |
| 2 | 48905d4b1 | `yarn dedupe` (lockfile only) |
| 3 | 0133bdda1 | `yarn dedupe --check` step + `mainWorkflowGates.test.ts` |
| 3 | 689c61e7b | six todos moved to completed with `resolves_phase: 251` |

## Proofs

**cross-spawn (checks 1-3, all pass):**
- `npm view cross-spawn time --json`: `"7.1.2": "2026-11-29T03:57:00.653Z"` (unchanged)
- The `"cross-spawn@npm:^7.0.6"` block, extracted with awk from `git show e15f288f2:yarn.lock` and from HEAD's `yarn.lock`, is identical by `diff` (7.1.2, checksum `10c0/cecdc14a…80d1`)
- `yarn audit:deps`: `0 new advisory(ies) at high+, 0 accepted`, exit 0. `security/audit-baseline.json` has `accepted: []`
- Check 4: STATE.md:708 and v2.17-MILESTONE-AUDIT.md:38 carry ", resolved 2026-12-13 (age gate passed 2026-12-06, checks re-run in phase 251)". STATE.md was edited on that one line, because no state command appends to an existing decision line.

**tsBuildInfoFile:** `node_modules/.bin/tsc -p <ws>/tsconfig.json --noEmit` was run after deleting any old artefact:
- apps/frontend: exit 2 (131 errors, all of the expected `.svelte`-resolution/implicit-any kind, unrelated), wrote `apps/frontend/.svelte-kit/tsconfig.tsbuildinfo`
- apps/docs: exit 0, wrote `apps/docs/.svelte-kit/tsconfig.tsbuildinfo`
- packages/supabase-types: exit 0, wrote `packages/supabase-types/build/tsconfig.tsbuildinfo`
- `ls <ws>/*.tsbuildinfo` was empty for all three; `git status --short` showed no untracked file.

**Other tracked top-level entries:** `git ls-tree --name-only HEAD` shows no other machine-local scaffold. `.agents`, `.claude`, `.planning` and `design` are project content, and `PRE-SHIP-REFACTORING.md` and `ROADMAP.md` are documents.

**Dedupe red (before `yarn dedupe`), exit 1:**
```
@rolldown/pluginutils@npm:^1.0.0 can be deduped from 1.0.1 to 1.1.1
@typescript-eslint/types@npm:^8.56.0 can be deduped from 8.70.1 to 8.74.0
globals@npm:^17.3.0 can be deduped from 17.12.0 to 17.14.0
nanoid@npm:^3.3.18 can be deduped from 3.3.19 to 3.3.20
@napi-rs/wasm-runtime@npm:^1.1.4 can be deduped from 1.2.4 to 1.2.6
@napi-rs/wasm-runtime@npm:^1.1.5 can be deduped from 1.2.4 to 1.2.6
brace-expansion@npm:^5.0.8 can be deduped from 5.0.12 to 5.1.0
magic-string@npm:^1.0.0 can be deduped from 1.4.2 to 1.4.5
postcss@npm:^8.4.49 can be deduped from 8.5.28 to 8.5.33
9 packages can be deduped using the highest strategy
```
After `yarn dedupe`: `yarn dedupe --check` exit 0. The age gate refused no target.

**Post-lockfile chain (all exit 0):** `yarn install --immutable`, `yarn build` (14/14, 0 cached), `yarn workspace @openvaa/docs check`, docs `test:unit` (8 files / 48 tests, the same count as before the edit), docs `build`, docs `validate:links --check`, docs `check:research-quotes --base d414a0642` (22/22 spans identical), `yarn audit:deps`, `yarn workspace @openvaa/frontend build`, `yarn test:unit` (27/27 tasks).

**Wiring test:** `yarn workspace @openvaa/repo-gates test:unit mainWorkflowGates` was RED before the main.yaml edit (`expected -1 to be greater than 2`, 1 failed / 1 passed) and GREEN after (2 passed). The full repo-gates suite passes 345 tests with 1 skipped. `yarn workspace @openvaa/repo-gates typecheck`, eslint, prettier and `yarn assert:declared-imports` all exit 0.

## Coordination check

`git log merge-base..origin/<br> -- <file>` found other-branch commits on only two of the plan's files:
- `package.json`: feat/admin-content-editing (2 commits). This plan removes only the root `glob` line.
- `yarn.lock`: feat/voter-production-readiness (1 commit). A lockfile conflict is resolved on restack by `yarn install`, then `yarn dedupe`.

No other branch touches the other files, including main.yaml, the tsconfigs, the docs config and `.yarnrc.yml`. The branches checked were feat/voter-production-readiness, feat/admin-content-editing, akita-ship-wip, feat/v2.18-contestant-production and gsd/from-deployment-terraform-supabase.

## Deviations from Plan

**1. [Rule 3 - Blocking] `yarn lint:workflows` could not pull its image.** Docker Hub answered `429 Too Many Requests` for the digest-pinned `rhysd/actionlint` image. I ran the same actionlint version (v1.7.12, built from source with `go run github.com/rhysd/actionlint/cmd/actionlint@v1.7.12`) with `-no-color` on the same four workflows the script lists. It exited 0 with no findings. No repository file changed. `yarn lint:workflows` itself should be re-run once the pull limit clears; the next plan that touches workflows will run it.

**2. `check:research-quotes` needs `--base`.** The plan named it without arguments, which exits 2 with a usage error. I re-ran it with `--base d414a0642` and it exited 0.

**3. Todo step out of date (as the plan anticipated).** The docs `server` project was kept, not the whole `test:` block, because the docs scripts now have tests.

## Known Stubs

None.

## Self-Check: PASSED

The created and modified files exist, and all seven commit hashes are present in `git log`.
