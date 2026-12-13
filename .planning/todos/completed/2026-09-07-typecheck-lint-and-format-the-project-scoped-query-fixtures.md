---
tags: [tooling, improvement]
keywords: [fixtures, typecheck, prettier, scripts, guard]
resolves_phase: 251
audit_acknowledged:
  milestone: v2.18
  at: 2026-12-12
triage:
  date: 2026-12-13
  package: "ci"
  app: "none"
  type: "ci-tooling"
  size: S
  prod_risk: L
  user_visible: no
  needs_decision: no
  possibly_stale: no
  worked_on_elsewhere: "none"
  note: "Mostly config; batch with sibling guard todos"
---

# The project-scoped query fixtures are read by no typechecker, linter or formatter

**Filed:** 2026-09-07
**Source:** Phase 161 plan 16 (161-REVIEW.md IN-03, restating the prior review's IN-08)
**Effort:** ~1 plan, mostly configuration

## What

`scripts/fixtures/project-scoped-queries/*.fixture.ts` are TypeScript files that nothing typechecks,
nothing lints and nothing formats:

- `scripts/` is not a Yarn workspace, so `turbo run typecheck` never reaches it.
- There is no root `tsconfig.json` that includes it.
- `.prettierignore` excludes `scripts/fixtures/`.

The four fixtures now carry more than forty hand-authored call shapes between them, and the guard's
self-test asserts EXACT counts over all four. Those counts are the phase's whole precision mechanism,
and they depend on the fixtures being what they claim to be — a mistyped member, a missing brace or a
stray character changes what the matchers read with nothing but the counts to notice.

## Why it is not done here

Plan 161-16 does not touch the fixtures at all; its file set is the gate spec, the guard's docblock
and `.gitignore`. Adding a tsconfig for `scripts/` and wiring it into `lint:check` is a build-config
change affecting every file under `scripts/`, not only these four, and it will surface pre-existing
errors in sibling `assert-*.mjs` helpers that have never been typechecked either — which is a
worthwhile sweep and a different one.

## What would make it worth doing

A count moving for a reason nobody can explain. The failure mode is quiet: the guard reports the
number it reports, and a malformed fixture looks exactly like a matcher that stopped matching. It is
also cheap insurance now that the counts are load-bearing in three places (the self-test, the family
tally, and the per-message exact counts).

## Scope when picked up

1. Add `scripts/fixtures/tsconfig.json` with `noEmit`, `strict`, and no `lib.dom`, including only the
   fixture directory.
2. Wire it beside `typecheck:tests` in the root `package.json`, so it is a link of the `lint:check`
   chain rather than a command somebody has to remember.
3. Remove `scripts/fixtures/` from `.prettierignore`, or state in each fixture's docblock that the
   guard's regexes are its only reader — the point is that the answer is written down either way.
4. Expect the fixtures to need small repairs: they are written to be READ as text and have never been
   compiled, so some shapes may not typecheck as written. A shape that has to change is a shape whose
   self-test count has to be re-measured, not adjusted.

## Update 2026-10-07 (Phase 174, plan 174-10)

The script beside the fixtures is in the same position. `scripts/assert-project-scoped-queries.mjs` reports 8 ESLint errors when linted directly (`no-console` among them), measured by 174-08 before and after its own edit of the file, and no gate row lints `scripts/`. Whatever chain is added for the fixtures should take the `.mjs` gates under `scripts/` with it, or state that they are exempt and why.

## Resolution (phase 251, 2026-12-13)

Commit 26d5b4061 does all three.

- **Typecheck:** `scripts/tsconfig.json` (`@openvaa/repo-gates`) includes `fixtures/project-scoped-queries/**/*.ts`. One error surfaced: TS2339 `auth` on `AnyClient` from `destructuredNestedPattern`. It was fixed by declaring `auth` in the helper type, not by changing the call shape.
- **Lint:** `@openvaa/repo-gates` has `"lint": "eslint fixtures/project-scoped-queries"`, so `turbo run lint` (and `lint:check`) reaches it. An unused import planted in `clean.fixture.ts` turned it red. Two errors were measured, and both are deliberate shapes the guard reads, so they keep `eslint-disable-next-line` directives with reasons: `@typescript-eslint/no-this-alias` on `ownerAliasedClient`, and `quotes` on the template-literal key in `templateKeyComputedFunctionsMember`. The quotes autofix would have erased the spelling that function exists to exercise.
- **Format:** `.prettierignore` now reads `scripts/fixtures/*` plus `!scripts/fixtures/project-scoped-queries/`. `prettier --file-info` reports `scripts/fixtures/assert-comment-hygiene.input.ts` as ignored and `project-scoped-queries/clean.fixture.ts` as not ignored. Two statements keep `// prettier-ignore`, each with a reason line above it, because their line layout is the shape under test: the multi-line destructure in `destructuredAcrossLines`, and the one-line nested pattern in `destructuredNestedPattern`. Formatting them kept the self-test counts unchanged, but `projectScopingGate` failed ("destructuredAcrossLines must span lines"). This is the written answer to "do not get formatted".
- **Counts:** `node scripts/assert-project-scoped-queries.mjs --self-test` printed byte-identical output before and after (41/0/13/0 lines; 41/8/13/2 accesses). `projectScopingGate` passes 121/121.

**The `.mjs` guards under `scripts/` (update 2026-10-07):** these are deliberately not linted by this chain. `eslint scripts` reports 295 errors over 30 files on 2026-12-13 (297 over 31 before the two fixture errors were fixed). By rule: `quotes` 123, `no-console` 70, `func-style` 38, unused-imports 59, `import-x/first` 17, and others. 184 are autofixable. Linting them needs a decision on `no-console` for scripts whose output is their purpose. The autofix would also move the line numbers the `file:line` expected files of other fixtures pin (`declared-imports`, `assert-no-candidate-app-names.input.ts`). The lint scope of `scripts/` is owned by `2026-08-29-153-pre-commit-eslint-red-on-mjs-and-apps-docs`, which records this count.
