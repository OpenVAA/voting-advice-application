---
phase: 241-admin-kit-and-existing-pages-migrated
plan: 02
subsystem: frontend/admin-kit
tags: [admin, kit, a11y, guard, svelte5]
requires: []
provides:
  - StatusBanner (statusBanner/) — K7
  - EmptyState (emptyState/) — K8
  - scripts/assert-admin-kit-markup.mjs with fixture pair and self-test; root script assert:admin-kit-markup (not in lint:check)
  - evidence/241-02-markup-report.txt — the pre-migration baseline (78 findings)
affects: [241-05, 241-06, 241-07, 241-08, 241-09]
tech-stack:
  added: []
  patterns: [text guard on the assert-no-candidate-app-names skeleton, whole-file tag parsing with brace-depth attribute spans]
key-files:
  created:
    - apps/frontend/src/lib/admin/components/statusBanner/{StatusBanner.svelte,StatusBanner.type.ts,index.ts,StatusBanner.svelte.test.ts}
    - apps/frontend/src/lib/admin/components/emptyState/{EmptyState.svelte,EmptyState.type.ts,index.ts,EmptyState.svelte.test.ts}
    - scripts/assert-admin-kit-markup.mjs
    - scripts/fixtures/assert-admin-kit-markup.input.svelte
    - scripts/fixtures/assert-admin-kit-markup.expected.svelte.violations
    - .planning/workstreams/admin-content/phases/241-admin-kit-and-existing-pages-migrated/evidence/241-02-markup-report.txt
  modified:
    - package.json
decisions:
  - "KIT-03 guard is a standalone Node text guard, not an ESLint rule (the plan's recorded decision)"
  - "btn-class and non-semantic-colour report one finding per attribute value; tag rules one per tag"
  - "alert-call applies to the whole .svelte file outside HTML comments (markup handlers included), not only to <script> blocks"
metrics:
  duration: ~30 min
  completed: 2026-12-13
  tasks: 2
  files: 13
---

# Phase 241 Plan 02: StatusBanner, EmptyState and the KIT-03 markup guard Summary

`StatusBanner` (K7: an always-mounted polite live region, or alert/static modes, tone told by icon and border) and `EmptyState` (K8). Both have unit tests that end in axe checks. The KIT-03/KIT-04 markup guard `scripts/assert-admin-kit-markup.mjs` comes with a 19-finding fixture and a self-test. It was seen failing on a corrupted expectation and on the unmigrated tree, where it reported 78 findings.

## Tasks

| # | Task | Commit |
|---|------|--------|
| 1 | StatusBanner and EmptyState + tests | 88f592d15 |
| 2 | Markup guard, fixture pair, `assert:admin-kit-markup`, pre-migration report | eb3224908 |

Precondition: top level `/home/user/wt-241`, branch `wt/241`, clean tree, up to date with `origin/feat/admin-content-editing`. No stack command ran, and no E2E ran because none is planned: no route imports these components yet.

## Final contracts

- **StatusBanner**: `mode?: 'live' | 'alert' | 'static'` (default `live`), `tone?: 'info' | 'success' | 'warning' | 'error'` (default `info`), `message?`, `children?`, and rest props on the outer `div`.
  - Live mode renders `role="status" aria-live="polite" aria-atomic="true"`. Alert mode renders `role="alert"`. Static mode renders no role.
  - The box (`flex items-start gap-sm rounded-box border-s-4 bg-base-200 p-md text-base-content` plus `border-{tone}`) renders only while `message` is non-empty or `children` are given.
  - The box holds the tone's icon (`info`/`check`/`warning`/`important`, aria-hidden), then the message `<span>`, then `children` in a `gap-xs` column.
- **EmptyState**: `message`, `icon?`, `action?`, and rest props on the outer `div` (`flex flex-col items-center gap-md py-lg text-center`). It has no role. The optional `Icon` is `size="lg" class="text-secondary"` and aria-hidden.
- **Guard**: `node scripts/assert-admin-kit-markup.mjs [--report | --self-test]`. Exit codes: a gate run exits 1 on any finding; `--report` exits 0 unless the self-test fails; a usage error exits 2.
  - It checks the tracked `.svelte`/`.ts` files under `routes/admin/` and `lib/admin/`, plus `AdminNav.svelte`. It skips the seven kit directories and test files.
  - Markup rules work on whole-file tag parsing, ignoring HTML comments and the contents of `<script>`/`<style>`. An attribute span runs to its closing `>`, counted with brace depth and quote awareness.

## Seen failing

- `--self-test` passes against the committed fixture: `Admin-kit-markup guard — self-test passed: 19 finding(s) on the fixture, 19 expected.`, exit 0.
- With line `input.svelte:21: raw-button` altered to `raw-select` in the working tree, `--self-test` exits 1. It printed `self-test: expected but not reported: scripts/fixtures/assert-admin-kit-markup.input.svelte:21: raw-select` / `self-test: reported but not expected: …:21: raw-button` / `Admin-kit-markup guard — self-test FAILED: 19 finding(s) on the fixture, 19 expected.` The file was then restored.
- A gate run on the unmigrated tree exits 1 with 78 findings, `--report` exits 0, and `--bogus` exits 2.

## Pre-migration report (per-rule counts)

| Rule | Count | Audit (240, bc53df3f1) |
|------|------:|-------|
| raw-input | 22 | 48 `<input` − 2 in AdminTable (now kit) − 24 hidden = 22 (6 checkboxes, 3 radios among them) |
| btn-class | 18 | 16 `\bbtn( \|")` lines + 2 `class="btn-sm"` on `Button` (FeatureJobs:76,115, audit "borderline", not matched by its grep) |
| raw-button | 12 | 12 |
| raw-select | 10 | 10 |
| raw-modal | 5 | 5 |
| dialog-confirmation | 5 | 11 `ButtonWithConfirmation` − 6 inline |
| raw-textarea | 4 | 4 |
| alert-call | 2 | 2 |
| raw-dialog | 0 | 0 |
| non-semantic-colour | 0 | 0 (planning measurement) |
| **total** | **78** | |

- No finding names the login page (`grep -c 'routes/admin/login/'` on the report prints 0).
- No finding is on a line holding a hidden input; each finding's source line was checked.
- No finding is in a kit directory.
- The per-file table and the full reconciliation are in `evidence/241-02-markup-report.txt`.

## Deviations from Plan

1. **[Rule 2 - correctness] Real icon assertion.** The tone test mocks the four material SVG modules with marked paths and asserts the rendered icon by that marker. Checking the class name alone would pass with any icon. To show the test can fail, mapping `success` to `info` was tried once: the test failed, and the mapping was reverted.
2. **`alert-call` scope.** It applies to the whole `.svelte` file outside HTML comments, not only to `<script>` blocks, so an `onclick={() => alert(…)}` handler in markup is caught too. On the tree the count is the same: 2.
3. **Report wording.** The appended reconciliation names the login page in words rather than by path, and writes `type=hidden` unquoted. This keeps the plan's `grep -c 'routes/admin/login/'` and the `type="hidden"` spot check meaningful on the findings.
4. **TDD order.** The tests and the implementation of each task are in one commit, as in 241-01, with one test per behaviour bullet.

## Known Stubs

None. The components and the guard are not yet used by any route. 241-05 to 241-08 use them, and 241-09 wires the guard into `lint:check`.

## Verification

- `yarn workspace @openvaa/frontend test:unit src/lib/admin/components` passes: 8 files, 51 tests.
- `yarn workspace @openvaa/frontend check` finds 0 errors and 0 warnings.
- `yarn lint:check` exits 0. `assert:comment-hygiene`, `assert:no-candidate-app-names` and `assert:test-keys-scope` were re-run with the new files staged and pass.
- The plan's Task 2 `<automated>` verify chain passed.
- Neither component contains `{@html`, a hex colour or a numeric spacing class.

## Self-Check: PASSED

- Every listed file exists. Commits 88f592d15 and eb3224908 are on `origin/feat/admin-content-editing`.
