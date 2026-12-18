---
phase: 246-question-editor
plan: 17
subsystem: app-shared-build
tags: [app-shared, tsup, code-splitting, sideEffects, bundle, d-14, tdd, e2e-targeted]
requires:
  - phase: 246-question-editor
    provides: "246-15's voter-closure measurement and leak diagnosis; operator ruling D-14 (option C)"
provides:
  - "@openvaa/app-shared built as separate modules: entry glob of every non-test source module, splitting: true, sideEffects: false"
  - "tsup.config.test.ts 'the package build' block: two-entry bundler probe, Node-resolvable output, overlay applied, single logger module"
  - "voter-grep.mjs: per-marker voter-closure / admin-only file hits"
  - "Production voter closure free of orderKeys and the question admin schemas; voter raw 2,137,463 -> 2,132,811"
affects: [246-18]
tech-stack:
  added: []
  patterns: ["a package carrying admin-only code beside voter code is built per module so the consumer's bundler can drop what it does not import"]
key-files:
  created:
    - .planning/workstreams/admin-content/phases/246-question-editor/scripts/voter-grep.mjs
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-17-bundle.md
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-17-measure-pre.json
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-17-e2e.md
  modified:
    - packages/app-shared/tsup.config.ts
    - packages/app-shared/tsup.config.test.ts
    - packages/app-shared/package.json
    - packages/app-shared/README.md
    - packages/README.md
    - .planning/workstreams/admin-content/phases/246-question-editor/evidence/246-applied-versions.txt
key-decisions:
  - "D-14 implemented as specified: tsup entry ['src/**/*.ts', '!src/**/*.test.ts'] with splitting: true; format, outDir, clean, sourcemap and the instance overlay plugin unchanged; exports map byte-identical; orderKeys stays in app-shared (D-06)"
  - "\"sideEffects\": false (boolean form) after auditing every non-test src module's top-level statements: none has an import-time effect"
requirements-completed: [EDIT-02, EDIT-04]
duration: 42min
completed: 2026-12-15
---

# Phase 246 Plan 17: app-shared separate-modules build Summary

**`@openvaa/app-shared` now builds every source module as a tsup entry with esbuild code splitting and declares `"sideEffects": false`, so Vite leaves `orderKeys` and the question admin schemas out of the voter closure. The closure shrank 4,652 B raw, the package's barrel, `exports` and Node consumers are unchanged, and all gates and ten targeted E2E projects are green.**

## Performance

- Duration: about 42 min (07:20 → 08:02 UTC), most of it the ten E2E runs (07:34 → 08:01)
- Tasks: 3 of 3
- Files: 5 under `packages/`, 5 planning files (plus the applied-versions log)

## Build shape chosen

`packages/app-shared/tsup.config.ts`: `entry: ['src/**/*.ts', '!src/**/*.test.ts']`, `splitting: true`, with a one-line comment saying why. Everything else stays as it was: `format: ['esm']`, `outDir: 'dist'`, `clean: true`, `sourcemap: true` and the `instanceStaticSettings` plugin. esbuild emits one file per source module (`dist/utils/orderKeys.js`, …), shared `dist/chunk-*.js` files, and `.js`-suffixed relative imports. The sources keep extensionless imports, and `dist/index.js` stays the barrel (`dist/index.d.ts` its types from `tsc`). `package.json` gains only `"sideEffects": false`; `exports` is byte-identical. The `bundle: false` fallback was not needed.

## Side-effect audit

I parsed every non-test `src/**/*.ts` with the TypeScript AST and listed each top-level statement that is not an import, export, function, type, interface, class or enum declaration:

- `data/argumentType.ts`, `data/requestedParentName.ts`, `data/interchange/{fromStoredRows,parseQuestionInterchange,questionInterchangeErrors,questionInterchangeTable}.ts`, `settings/{contestantAppSettings,dynamicSettings,dynamicSettings.type,resolveStaticSettings,staticSettings}.ts`, `utils/{csv,fetchAllRows,mergeSettings,orderKeys}.ts`: only `const` literals, regexes, `String.fromCharCode`, `new Set([...])`, and pure computations over those (`fixedColumns()`, `flatMap`).
- `data/interchange/questionInterchange.schema.ts`: const literals, `/* @__PURE__ */` zod schema construction, and `void listsEqualDataTypes;`, a compile-time type check that has no runtime effect.
- `data/schemas/*.schema.ts` (contestantAdminResult, localizedString, nominationReview, questionAdmin, sendEmailResult, storedAnswers, storedCustomization, storedImage, storedSettings), `settings/staticSettings.schema.ts`: zod schema construction, `Object.keys(...).join(',')`, and `defaultLocaleCode(staticSettings.supportedLocales)` in `storedAnswers.schema.ts`. All are pure.
- `logging/logger.ts`: `const LEVELS`, `let config = { level: 'silent' }` (module state with an initialiser, no effect), and `const log = {...}`. Its `console.*` calls are inside functions.
- I found no `z.config`, `globalRegistry`, `.register(`, `globalThis`, `window.` or `process.` at module level.

No module has an import-time effect, so `sideEffects` uses the boolean form (threat T-246-66).

## Probe: red, then green

The `the package build` block in `tsup.config.test.ts` builds with the package's own default-export config, with its entries resolved against the package directory and output going to a temp directory. Then Vite's `build` (`write: false`, `minify: false`, `zod`/`@openvaa/*` external) bundles two probe entries:

- **RED at `25b4c22a6`** (single-file config): `keeps the orderKeys code out of the chunks of an entry that does not import it` failed at `expect(closureCode(chunks, 'voter')).not.toContain(ORDER_KEYS_MARKER)`. The voter closure's shared chunk held the whole `orderKeys` code and ended `export { log as n, staticSettings as r, diffToMoves as t };`. The other 7 cases passed: Node-resolvable, overlay, logger, and the 4 existing `instanceStaticSettings` cases after the hoist. Result: 1 failed | 7 passed.
- **GREEN at `06ed76e2d`**: 8/8; `@openvaa/app-shared` 570/570.
- Task 1 verify: exit 0. It covers the build, unit tests, the presence of `dist/utils/orderKeys.js` and `dist/index.d.ts`, a Node import from `packages/dev-seed` (with the `diffToMoves` function and `staticSettings.supportedLocales` present), and no `.js` extension in TS-internal imports.

## Bundle verdict and numbers (`evidence/246-17-bundle.md`)

| | Voter JS files / raw / gzip | Admin-only files / raw / gzip |
|---|---|---|
| pre (single file) | 86 / 2,137,463 / 631,478 | 51 / 382,546 / 124,622 |
| post (separate modules) | 89 / 2,132,811 / 630,646 | 51 / 387,563 / 126,390 |

- The `orderKeys` marker went from 1 voter hit to **0 voter hits**, with 1 admin-only hit.
- Voter raw went **−4,652**: post ≤ pre, the ceiling held.
- The node count (73) and the app CSS are unchanged.

## Schema-marker result

The markers are `candidate_count`, `organization_count` and `question_ids`. They come from `QuestionAnswerCountsSchema` and `QuestionReorderPayloadSchema` and were read from the pre build's app-shared chunk. Their only other sources are the admin writer and `reorderModel.ts`, both admin-only. The controls `admin_question_answer_counts` and `admin_reorder_questions` had 0 voter hits in both snapshots. Pre, each schema marker had 1 voter hit; post, each has **0 voter hits**. The question admin schemas have left the voter closure too, so there is no operator item.

## Gates

`yarn build`, `yarn lint:check`, `yarn format:check`, `frontend check` (0 errors, 0 warnings), `yarn test:unit`, `docs build` and `assert:comment-hygiene` each exited 0.

- `yarn test:unit` passed 27/27 tasks. That includes dev-seed `turboBuildInputsGate.test.ts` 14/14 and app-shared 570.
- `npx turbo run build --filter=@openvaa/app-shared` was run twice and the second run was `FULL TURBO`.

## Targeted E2E (`evidence/246-17-e2e.md`)

Ten projects ran at HEAD `820bfd3b6`, one hold each. Every wrapper exited 0, no run was void and `project-pins` exited 0 for all ten:

- `voter-journey` 3, `voter-journey-mobile` 1, `voter-results-redraw` 5, `cold-entry-dataroot` 3, `contestant-journey` 3, `cold-entry-dataroot-contestant` 1, `client-error-reporting` 5, `voter-locale-prefix` 3: each equal to 245-full.
- `admin-questions` 66 (cumulative +24) and `admin-a11y-scan` 18 (cumulative +2).

The delta from this plan is 0 everywhere and no title was removed. 246-18's full run completes the proof.

## Task Commits

1. **Task 1 RED**: `25b4c22a6` `test(246-17): [package] app-shared build probe for per-module output`
2. **Task 1 GREEN**: `06ed76e2d` `feat(246-17): [package] build app-shared as separate modules`
3. **Task 2**: `820bfd3b6` `docs(246-17): [package] app-shared build docs; bundle re-measure`
4. **Task 3**: `a3dff9cde` `docs(246-17): targeted E2E`

## Deviations from Plan

1. **[Rule 3 - Blocking] The probe uses Vite 8's bundler, Rolldown.** The repository's `vite` is 8.3.8, which bundles with Rolldown rather than Rollup. The probe calls Vite's `build` with `build.rollupOptions` as the plan says; Vite 8 still accepts that option. It types the output with `Rolldown.OutputChunk` from `vite`. This measures the bundler the frontend actually uses. Files: `packages/app-shared/tsup.config.test.ts`.
2. **[Rule 2] Two control markers in the bundle evidence.** `candidate_count`, `organization_count` and `question_ids` also occur in two admin-only frontend sources (`supabaseAdminWriter.ts`, `reorderModel.ts`), so they are not strictly unique to `questionAdmin.schema.ts`. I added the RPC-name controls `admin_question_answer_counts` and `admin_reorder_questions` (0 voter hits in both snapshots), which shows that any voter hit could only come from the schema. This is recorded in `246-17-bundle.md` § Markers.
3. **[Rule 3] Applied-versions log committed with the E2E evidence.** `e2e-hold.sh` appends one line per run to `evidence/246-applied-versions.txt`, outside the plan's file list. I committed it with Task 3 so the tree is clean.

No plan-provided check command was broken: all three verify blocks ran as written and exited 0.

## Known Stubs

None.

## Threat Flags

None. No new network, auth or schema surface. T-246-63 to T-246-66 are mitigated as planned: the probe and voter-grep cover the voter bundle, the overlay test covers the instance overlay, the logger and Node-resolvable tests plus the dev-seed import and `client-error-reporting` cover duplicated state, and the side-effect audit covers `sideEffects`.

## Self-Check: PASSED

- FOUND: `packages/app-shared/tsup.config.ts` (`splitting: true`), `packages/app-shared/tsup.config.test.ts` (`The stored rows repeat an id.`), `packages/app-shared/package.json` (`"default": "./dist/index.js"`, `"sideEffects": false`)
- FOUND: `scripts/voter-grep.mjs`, `evidence/246-17-bundle.md` (`**Verdict`), `evidence/246-17-measure-pre.json`, `evidence/246-17-e2e.md`
- FOUND commits: `25b4c22a6`, `06ed76e2d`, `820bfd3b6`, `a3dff9cde`
