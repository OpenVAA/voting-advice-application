---
phase: 248-question-management-end-to-end-sign-off-and-docs
plan: 02
subsystem: admin-i18n-guard
tags: [i18n, guard, lint, admin-app, close-02]
requires:
  - phase: 241
    provides: "assert-admin-kit-markup.mjs contract (gate / --report / --self-test, @as fixture) and scripts/lib/text-guard.mjs"
provides:
  - "scripts/assert-admin-literals.mjs: svelte/compiler AST guard with rules markup-text, attribute-text, error-message over the Admin scope (kit directories included), in lint:check after assert:admin-kit-markup"
  - "Admin question, category and contestant loads throw t('error.404') / t('error.500') in the request's locale"
  - "Admin front page Jobs button label from t('adminApp.jobs.title'), recorded as the second v2.20 front-page exception"
affects: [248-03, 248-07]
tech-stack:
  added: []
  patterns:
    - "Guard resolves svelte/compiler from the frontend workspace with createRequire, so scripts/ gains no dependency"
    - "Route unit tests pin a load error's message to the catalogue key (body.message === t('error.404'))"
key-files:
  created:
    - scripts/assert-admin-literals.mjs
    - scripts/fixtures/assert-admin-literals.input.svelte
    - scripts/fixtures/assert-admin-literals.expected.svelte.violations
    - .planning/workstreams/admin-content/phases/248-question-management-end-to-end-sign-off-and-docs/evidence/248-02-e2e.md
  modified:
    - package.json
    - apps/frontend/src/routes/admin/(protected)/+page.svelte
    - apps/frontend/src/routes/admin/(protected)/questions/[questionId=uuid]/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/questions/new/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/questions/categories/[categoryId=uuid]/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/questions/categories/new/+page.server.ts
    - apps/frontend/src/routes/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.server.ts
    - the five matching page.server.test.ts files
    - .planning/workstreams/admin-content/STATE.md
decisions:
  - "attribute-text reports a user-facing attribute whose value holds any static text part with two or more letters, including a value mixing text and expressions"
  - "ALLOWED_TOKENS is empty: the scan needed no exemption"
  - "Route tests assert the thrown message equals t('error.404') / t('error.500'); each new assertion was seen red against the English message"
metrics:
  duration: "about 1 h 45 min (targeted runs of 77.2 and 0.9 min)"
  completed: 2026-12-16
  tasks: 2
  files: 17
---

# Phase 248 Plan 02: Admin-literals guard and English-leak fixes Summary

An AST guard, `scripts/assert-admin-literals.mjs`, now fails `lint:check` on any static English text in Admin markup or user-facing attributes and any `error()` with a literal message; its nine pre-fix findings are fixed: eight load errors now throw the catalogue's `error.404` / `error.500` in the request's locale, and the v2.20-owned front page's Jobs button reads `t('adminApp.jobs.title')` under an exact one-line check and a recorded ownership exception.

## What was built

- **Guard** (`scripts/assert-admin-literals.mjs`): the kit-markup guard's contract (gate, `--report`, `--self-test`; `<path>:<line>: <rule>` on stdout, summary on stderr; exit 0/1/2; self-test run in every invocation). It parses `.svelte` files with the frontend's `svelte/compiler` (`modern: true`) and walks every fragment: `markup-text` (template `Text` with `\p{L}{2,}`, skipping comments, `<script>`, `<style>`), `attribute-text` (static text in `aria-label`, `aria-description`, `title`, `placeholder`, `alt`, `label`, `text`, `heading`, `description`, `hint`, `summary`). `error-message` scans `.ts` files and `.svelte` instance/module scripts with comments blanked by `scripts/lib/comment-spans.mjs`, for `error(<4xx|5xx>, '<letters>')` or an expression-free template literal. A file that does not parse counts as unreadable (exit 1). Scope: the kit-markup guard's trees and `AdminNav.svelte`, the kit's own directories included, tests excluded.
- **Fixture**: a page segment (two script `error()` hits, eight markup and attribute hits across `{#if}`, `{#each}`, `{#snippet}`; negatives: expression attribute, `t()` text, whitespace and punctuation, a non-listed prop, single letter, comment, `<style>`), a `.ts` segment (single-line and multi-line hits; block comment, `t()`, `console.error`, `log.error` negatives), a kit-directory segment (scanned), a test file and an out-of-scope page (not scanned). 14 expected findings.
- **Fixes**: the eight calls in `questions/[questionId]` (2), `questions/new`, `questions/categories/new`, `questions/categories/[categoryId]` (2), `contestants/[entityType]/[entityId]` (2), each file importing `t` from `#lib/i18n/index.ts`. Front page line 39 only.
- **Wiring**: `assert:admin-literals` script; `lint:check` runs it right after `assert:admin-kit-markup`.
- **STATE.md**: the "same file: second exception" row below Phase 240's.

## Guard report

Pre-fix `--report`: exactly nine findings, the front-page `attribute-text` at line 39 and the eight `error-message` lines the plan named (full output in `evidence/248-02-e2e.md`). After the fixes: exit 0, 0 findings, self-test 14/14.

## E2E

| Run | HEAD | Exit | Counts | Wall clock |
| --- | --- | --- | --- | --- |
| `tests/e2e-runs/248-02-green` (`--project admin-access`, 123 projects) | `fab013bb7` | 0 | 992/992, 0 failed/flaky/skipped/did-not-run | 77.2 min |
| `tests/e2e-runs/248-02-green-landing` (`--project invitation-landing`) | `fab013bb7` | 0 | 10/10, 0 failed/flaky/skipped/did-not-run | 0.9 min |

Neither run void. `project-pins.mjs` exit 0 on all three calls (120 projects vs `247-full`; the three `perm-question-drafts` projects vs `248-01-green`; `invitation-landing` with its base setup/teardown vs `247-full`): every delta +0, 0 titles added, 0 removed. No red run: the plan adds no E2E test.

Delta: none (248-02 adds no test). The full suite stays at 1149 expected for 248-07 (247-full 1140 + 248-01's +9).

Deferred: `perm-closed-project` → `248-full` (asserts the Jobs link by its unchanged English name; its closure is the whole suite).

## Commits

- `c75169fab` fix(248-02): admin-literals guard; Admin load errors in the request's locale
- `379edff65` fix(248-02): front-page Jobs label from the catalogue; guard in lint:check
- `fab013bb7` docs(248-02): record the second front-page exception
- `49eed4402` docs(248-02): targeted E2E

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 2 - Missing test coverage] Route tests pin the translated message**
- **Found during:** Task 1
- **Issue:** No route unit test asserted a load error's message, so a regression to an English literal would pass the unit suite.
- **Fix:** The question, new-question, category and new-category tests assert `body: { message: t('error.404' | 'error.500') }`; the contestant page test gains a two-case `it.each` (entity not found, account not found) for its 404. With the English messages temporarily restored, the four touched assertions in the question and contestant files failed; restored to `t()`, 285/285 passed. `questions/new/page.server.test.ts` was not in the plan's file list but holds the new-question load's 500 test.
- **Commit:** `c75169fab`

No other deviation. `eslint` flags the guard's `console.log` (as it does `assert-admin-kit-markup.mjs`); `scripts/` is not in any lint gate, so the sibling's pattern was kept.

## Requirements

CLOSE-02 stays Pending in REQUIREMENTS.md: this plan is its source half, and 248-03 (rendered fi/sv scan) and 248-04 also carry it. The SDK's `requirements.mark-complete CLOSE-02` was reverted.

## Known Stubs

None.

## Threat Flags

None. T-248-04 mitigated by the exact two-line staged diff check and the STATE.md row; T-248-05 by the self-test run in every invocation and the guard in `lint:check`.

## Self-Check: PASSED

- `scripts/assert-admin-literals.mjs`, both fixture files and `evidence/248-02-e2e.md` exist; commits `c75169fab`, `379edff65`, `fab013bb7`, `49eed4402` are on `origin/feat/admin-content-editing`.
