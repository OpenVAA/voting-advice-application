---
phase: 254-milestone-code-debt
plan: 07
subsystem: dev-seed templates
tags: [dev-seed, templates, external-id, prefix, codemod]
requires: [254-06]
provides:
  - "e2e/base declares `externalIdPrefix: P` (P = 'test-e2e-base-'); its 183 fixed rows' own external_ids are bare, refs and answer-map keys keep the full id"
  - "basePrefixEquivalence.test.ts: the SHA-256 of the emitted rows, recorded before the change, plus the declared prefix and the bare row ids"
  - "setupFromTemplate tears down by the template's own prefix only; the e2e/base empty-prefix fallback is gone"
  - "a recorded AST codemod the v2.20 restack can rerun on its base.ts"
affects: [254-13]
tech-stack:
  added: []
  patterns: ["every built-in E2E template declares its prefix and writes its row ids bare"]
key-files:
  created:
    - packages/dev-seed/tests/templates/basePrefixEquivalence.test.ts
  modified:
    - packages/dev-seed/src/templates/e2e/base.ts
    - packages/dev-seed/tests/templates/base.test.ts
    - packages/dev-seed/tests/templates/base-app-settings.test.ts
    - packages/dev-seed/src/template/types.ts
    - packages/dev-seed/tests/fixtures/negctl-elections-sentinel.ts
    - packages/dev-seed/tests/fixtures/negctl-questions-answers.ts
    - tests/tests/setup/shared/setupFromTemplate.ts
decisions:
  - "Refs and answer-map keys stay written in full (not rewritten as `${P}…`), so the diff touches only the row-id lines and the restack conflict surface stays at 183 one-line hunks plus three"
  - "base.test.ts reads each fixed row under the id it is seeded with (prefix + own id), so its 99 id-based assertions keep stating seeded ids"
  - "setupFromTemplate refuses any prefix under 2 characters instead of mapping e2e/base onto a fallback"
requirements-completed: [SC-2, SC-6]
metrics:
  duration: "~85 min (code ~25 min, the targeted chain 55.8 min)"
  completed: 2026-12-14
---

# Phase 254 Plan 07: e2e/base declared prefix Summary

**`e2e/base` now declares `externalIdPrefix: P` (`P = 'test-e2e-base-'`). Its 183 fixed rows write their own `external_id` without the prefix, as the perm templates do. A recorded TypeScript-AST codemod made the change. The emitted rows are byte-identical: the SHA-256 of their canonical JSON is unchanged, and so is a full JSON dump compared with `cmp`. The `perm-closed-project` chain is green, 1034/1034 in 139 projects, with zero deltas and no title changes. This closes 253's deferred "literal non-empty prefix" item.**

## Tasks

| Task | Commit | Proof |
|------|--------|-------|
| 1 RED | (in the task-1 commit, per the plan) | `basePrefixEquivalence.test.ts` before the codemod: 2 failed (`declares the prefix`: `''` vs `'test-e2e-base-'`; `writes no fixed row id with the prefix`: 183 prefixed ids listed), 2 passed (the digest, recorded from this template, and `emits every row under the prefix`). |
| 1 GREEN | `6e1bc7586` refactor: declare e2e/base's external-id prefix | 4/4. dev-seed unit 85 files, 1376 tests passed. `typecheck` 0, `lint` 0 errors (15 warnings, all in generators the plan did not touch), `prettier --check` clean, `assert:comment-hygiene` 0. |
| 1 follow-through | `a89deccea` refactor: drop the empty-prefix route for e2e/base | `yarn typecheck:tests` 0; covered by the chain run. |
| 2 | this SUMMARY | `yarn build` 0; the chain run below. |

## Task 1: the conversion

- **Digest.** `runPipeline({ ...BUILT_IN_TEMPLATES['e2e/base'], projectId: '00000000-0000-0000-0000-0000000000e2' }, overrides)` and then `fanOutLocales`. The test hashes the canonical JSON of every emitted collection, with keys sorted and `undefined` dropped. The digest is `66342fc583e468566fe3d23ebcc335bb51cedf2a6075c87aaffd3c1c04b66deb`, before and after. A second proof: a pretty-printed JSON dump of the same rows (144515 bytes) is `cmp`-identical before and after.
- **`git grep -c "test-e2e-base-" packages/dev-seed/src/templates/e2e/base.ts`:** 624 lines before, 442 after. 183 row ids were stripped. The `const P` line and the one-line header bullet add one line each, net +1.
- **Rows stripped, by collection:** elections 2, constituency_groups 2, constituencies 6, organizations 10, alliances 2, question_categories 8, questions 28, candidates 49, nominations 75, app_settings 1.
- **Header.** The `externalIdPrefix: ''` convention bullet now states the new convention on one line. It is one line because the comment-hygiene guard rejects a soft-wrapped bullet. The id catalogue under it still names the seeded ids, which have not changed.

### Readers of the prefix (T-254-16)

| Reader | With `''` | With `'test-e2e-base-'` | Effect on e2e/base |
|--------|-----------|-------------------------|--------------------|
| Generators (`${externalIdPrefix}${fx.external_id}`, 11 of them) | id written in full | prefix + bare id | identical ids (digest) |
| Generated rows (`${prefix}cand_0000`, …) | — | — | none: every e2e/base collection has `count: 0` |
| `Writer.uploadPortraits` → `selectCandidatesForPortraitUpload(prefix)` | `LIKE '%'` (every candidate in the project), then filtered to written ids (253-02) | `LIKE 'test-e2e-base-%'`, then the same filter | same set, same order (ordered by `external_id`), so the assignments are unchanged |
| `setupFromTemplate` teardown prefix | special case: `templateName === 'e2e/base'` mapped to `'test-e2e-base-'` | the template's own prefix | same `'test-e2e-base-'`; the fallback was removed (`a89deccea`), and a prefix under 2 characters now throws before anything is written |
| `setupFromTemplate` probe / pre-clear / cleanup | `'test-e2e-base-'` (via the fallback) | `'test-e2e-base-'` | same |
| `tests/seed-test-data.ts`, `cli/seed.ts` (`yarn db:seed --template e2e/base`) | writer prefix `''` | writer prefix `'test-e2e-base-'` | portrait query narrowed only; same rows. `--external-id-prefix X` on e2e/base now gives `X` + bare id, not `X` + the full id; this is the documented meaning of the flag. |
| `runTeardown('test-e2e-base-')` in `base.teardown.ts` | prefix match | prefix match | same |

`ctx.externalIdPrefix` has no other reader in `packages/dev-seed/src`. `supabaseAdminClient.ts:903`'s note that "an empty prefix matches every candidate" still holds in general and was left as written.

## Codemod for the restack

Command, from the repository root, on the branch's own `base.ts`:

```bash
node --experimental-strip-types /path/to/base-prefix-codemod.mts packages/dev-seed/src/templates/e2e/base.ts
npx prettier --check packages/dev-seed/src/templates/e2e/base.ts
yarn workspace @openvaa/dev-seed test:unit -- basePrefixEquivalence
```

Before running it on a branch whose `base.ts` changes rows, recompute the digest from that branch's pre-codemod template. Do this by running the test and taking the received hash from the failure. Only the rows the branch itself changed move the digest, so the post-codemod run must reproduce the pre-codemod hash exactly.

**Dry run on v2.20.** `git show origin/feat/voter-production-readiness:packages/dev-seed/src/templates/e2e/base.ts`, with the codemod run on a copy. It also stripped 183 ids (the same per-collection counts), found the header bullet verbatim, and left 442 lines that contain the literal.

```ts
// Codemod: give packages/dev-seed/src/templates/e2e/base.ts a declared external-id prefix.
//
// Usage (from the repository root):
//   node --experimental-strip-types base-prefix-codemod.mts packages/dev-seed/src/templates/e2e/base.ts
//
// What it does, and nothing else:
//   1. In the object literal of `export const baseTemplate`, for every collection property whose value has a
//      `fixed: [ ... ]` array, strips the leading 'test-e2e-base-' from each array element's OWN top-level
//      `external_id` string literal. References inside a row (`parent`, `election`, `constituency`,
//      `organization`, `candidate`, `_constituencies`, …) and answer-map keys are left exactly as written,
//      because the generators prefix only a fixed row's own `external_id`.
//   2. Replaces `externalIdPrefix: ''` in that object literal with `externalIdPrefix: P`.
//   3. Inserts `const P = 'test-e2e-base-';` (preceded by a blank line) after the last import declaration.
//   4. Replaces the header's three-line `externalIdPrefix: ''` convention bullet with the new convention, if the
//      old text is present verbatim; otherwise prints a warning so the header is updated by hand.
// Edits are applied as text splices at AST positions, so formatting and every other byte are preserved.
// It refuses to run twice (exits 1 if `externalIdPrefix: ''` is not found) and prints the counts it changed.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const file = resolve(process.argv[2] ?? 'packages/dev-seed/src/templates/e2e/base.ts');
const require = createRequire(resolve('packages/dev-seed/package.json'));
const ts = require('typescript') as typeof import('typescript');

const PREFIX = 'test-e2e-base-';
const source = readFileSync(file, 'utf8');
const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);

type Splice = { start: number; end: number; text: string };
const splices: Array<Splice> = [];

function propName(p: import('typescript').ObjectLiteralElementLike): string | undefined {
  if (!ts.isPropertyAssignment(p)) return undefined;
  const n = p.name;
  if (ts.isIdentifier(n) || ts.isStringLiteral(n)) return n.text;
  return undefined;
}

let templateLiteral: import('typescript').ObjectLiteralExpression | undefined;
for (const stmt of sf.statements) {
  if (!ts.isVariableStatement(stmt)) continue;
  for (const decl of stmt.declarationList.declarations) {
    if (ts.isIdentifier(decl.name) && decl.name.text === 'baseTemplate' && decl.initializer) {
      let init = decl.initializer;
      while (ts.isSatisfiesExpression(init) || ts.isAsExpression(init) || ts.isParenthesizedExpression(init))
        init = init.expression;
      if (ts.isObjectLiteralExpression(init)) templateLiteral = init;
    }
  }
}
if (!templateLiteral) {
  console.error('baseTemplate object literal not found');
  process.exit(1);
}

let stripped = 0;
let prefixProp = 0;
const perCollection: Record<string, number> = {};
for (const prop of templateLiteral.properties) {
  const name = propName(prop);
  if (!name || !ts.isPropertyAssignment(prop)) continue;
  if (name === 'externalIdPrefix') {
    const init = prop.initializer;
    if (ts.isStringLiteral(init) && init.text === '') {
      splices.push({ start: init.getStart(sf), end: init.getEnd(), text: 'P' });
      prefixProp++;
    }
    continue;
  }
  if (!ts.isObjectLiteralExpression(prop.initializer)) continue;
  const fixed = prop.initializer.properties.find((p) => propName(p) === 'fixed');
  if (!fixed || !ts.isPropertyAssignment(fixed) || !ts.isArrayLiteralExpression(fixed.initializer)) continue;
  for (const el of fixed.initializer.elements) {
    if (!ts.isObjectLiteralExpression(el)) {
      console.error(`${name}: a fixed[] element is not an object literal (line ${sf.getLineAndCharacterOfPosition(el.getStart(sf)).line + 1})`);
      process.exit(1);
    }
    const idProp = el.properties.find((p) => propName(p) === 'external_id');
    if (!idProp || !ts.isPropertyAssignment(idProp)) continue;
    const init = idProp.initializer;
    if (!ts.isStringLiteral(init) || !init.text.startsWith(PREFIX)) {
      console.error(`${name}: an external_id that is not a '${PREFIX}…' string literal (line ${sf.getLineAndCharacterOfPosition(init.getStart(sf)).line + 1})`);
      process.exit(1);
    }
    const raw = init.getText(sf);
    const quote = raw[0];
    splices.push({ start: init.getStart(sf), end: init.getEnd(), text: `${quote}${init.text.slice(PREFIX.length)}${quote}` });
    stripped++;
    perCollection[name] = (perCollection[name] ?? 0) + 1;
  }
}
if (prefixProp !== 1) {
  console.error(`expected one \`externalIdPrefix: ''\` in baseTemplate, found ${prefixProp} (already converted?)`);
  process.exit(1);
}

const imports = sf.statements.filter(ts.isImportDeclaration);
const lastImport = imports[imports.length - 1];
if (!lastImport) {
  console.error('no import declaration to insert `const P` after');
  process.exit(1);
}
splices.push({ start: lastImport.getEnd(), end: lastImport.getEnd(), text: `\n\nconst P = '${PREFIX}';` });

let out = source;
for (const s of splices.sort((a, b) => b.start - a.start)) out = out.slice(0, s.start) + s.text + out.slice(s.end);

const OLD_HEADER = [
  " * - `externalIdPrefix: ''` — fixed[] external_ids are pre-written with the",
  ' *   full `test-e2e-base-` literal so `runTeardown(\'test-e2e-base-\', ...)`',
  ' *   matches verbatim.'
].join('\n');
const NEW_HEADER =
  " * - `externalIdPrefix: P`, `P = 'test-e2e-base-'` — a fixed[] row's own `external_id` is written without the prefix, which the generators prepend; references to other rows (`parent`, `election`, `constituency`, …) and answer-map keys carry the full id. `runTeardown('test-e2e-base-', ...)` clears every row.";
if (out.includes(OLD_HEADER)) out = out.replace(OLD_HEADER, NEW_HEADER);
else console.warn('WARNING: the header convention bullet was not found verbatim; update it by hand');

writeFileSync(file, out);
console.log(`stripped ${stripped} fixed-row external_ids:`, perCollection);
console.log('externalIdPrefix set to P; const P inserted after the last import');
```

## E2E (D-15, D-16, D-16a)

| Run | Exit | Void | Total | Passed | Failed | Flaky | Skipped | Did not run | Duration |
|-----|------|------|-------|--------|--------|-------|---------|-------------|----------|
| `tests/e2e-runs/254-07-perm-closed-project` | 0 | no | 1034 | 1034 | 0 | 0 | 0 | 0 | 55.8 min wall (22:10:33Z to 23:06:23Z), Playwright 3307 s; restore ok |

The plan's D-16a verify loop printed VERIFY-OK.

**Deltas against `253-final` plus the zero deltas of 254-01 to 254-06:**
- 139 projects in each run, and every project's total is equal: **delta 0**.
- Test identities (project, file, suite path, title) from `results.json`: 1034 in each run, and the multisets are equal. **No title pins changed.**
- The running expectation stays at 1034 tests in 139 projects.

## Files shared with other branches (D-14, the restack checklist)

Measured with `git diff --name-only origin/akita-ship-wip...origin/<branch>`. v2.21 (`feat/admin-content-editing`) and `feat/multi-tenant-foundations` share none of this plan's files. v2.20 (`feat/voter-production-readiness`) shares three:
- `packages/dev-seed/src/templates/e2e/base.ts`. v2.20 changes 111 lines. Rerun the codemod on v2.20's version; do not merge the hunks by hand.
- `packages/dev-seed/tests/templates/base.test.ts`. Here: `fragmentOf` returns each fixed row under its seeded id (memoised per table), plus a `seededTemplate()` for the "named once" count, and the prefix test now expects `'test-e2e-base-'`. Any test v2.20 adds that reads `fragmentOf`/`fixedOf` keeps working; one that reads `baseTemplate.<table>.fixed` directly by full id needs the seeded view.
- `packages/dev-seed/tests/templates/base-app-settings.test.ts`. Two assertions now read the seeded id or the row's identity.

## Closing ledger

This closes 253's deferred item "Literal non-empty `e2e/base` prefix" (row 1 of the deferred table in `.planning/milestones/v2.22-phases/253-tech-debt-test-hardening-and-close/253-VERIFICATION.md`, then "After v2.20 restack"). It was done here with a recorded codemod instead of waiting for the restack. There is no pending todo for it. The source todo, `2026-08-26-146-e2e-base-empty-external-id-prefix.md`, is already in `todos/completed`.

## Deviations from Plan

**1. [Rule 3 - Blocking] base.test.ts and base-app-settings.test.ts read the template's row ids directly**
- **Found during:** Task 1 GREEN. 101 tests failed, all on the bare row ids: 99 in `base.test.ts`, which also pinned `externalIdPrefix: ''`, and 2 in `base-app-settings.test.ts`.
- **Fix:** both files now read each fixed row under its seeded id. The pinned prefix test now expects `'test-e2e-base-'`. The plan's `files_modified` did not list these files.
- **Commit:** `6e1bc7586`.

**2. [Rule 1/hygiene] The empty-prefix route in `setupFromTemplate` and three comments described the old convention**
- `setupFromTemplate.ts` mapped `e2e/base`'s empty prefix onto a `'test-e2e-base-'` fallback. That branch now has no template, and its comments describe code that no longer exists. It was replaced with one check that throws on a prefix under 2 characters, and the teardown uses the template's prefix. The `types.ts` and two `negctl` fixture comments that cited e2e/base's `''` are trimmed.
- **Commit:** `a89deccea`.

**3. [Plan detail] The header bullet is a single line**
- The comment-hygiene guard (forced-line-break rule) rejected the codemod's first, wrapped header. The codemod was fixed, and the run was repeated from `git checkout -- base.ts`.

No Rule 4 decision was needed, and there were no auth gates.

## Known Stubs

None.

## Threat model

- T-254-15 is mitigated: the digest was recorded before the change and is asserted after it, and the dump `cmp` matched.
- T-254-16 is mitigated: every reader of the prefix is listed above, and the full chain, with its setups and teardowns, is green.

No new surface.

## Self-Check: PASSED

- `packages/dev-seed/tests/templates/basePrefixEquivalence.test.ts` and this SUMMARY exist.
- Commits `6e1bc7586` and `a89deccea` are in `git log`.
- `tests/e2e-runs/254-07-perm-closed-project` passes the D-16a check. The directory is git-ignored and kept on disk.
