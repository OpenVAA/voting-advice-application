---
phase: 223-front-pages-and-sharing
plan: 15
subsystem: testing
tags: [phase-gate, e2e, comment-hygiene, code-review, header, reflow, FRONT-01, FRONT-02, FRONT-03, FRONT-04, BAR-05]
requires:
  - 223-13 editor and closed-project E2E
  - 223-14 docs
provides:
  - "The phase's local gates, quality passes and targeted browser proof (operator ruling: no full run, no CI evidence at phase close)"
affects: [phase 223 verification, phase 229 milestone close (full run, CI evidence, voter-results visual baselines)]
tech-stack:
  added: []
  patterns: [the header's menu button may shrink and the logo scales within it, so the top bar never exceeds the viewport]
key-files:
  modified:
    - tests/tests/specs/perm/perm-front-page.spec.ts
    - apps/frontend/src/lib/layouts/main/Header.svelte
    - apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte
    - .planning/workstreams/voter-production/ROADMAP.md
key-decisions:
  - "Operator ruling 2026-12-18 17:57: the full suite and the CI evidence run only at milestone close (Phase 229); a phase closes on targeted projects"
  - "The header logo shrinks, keeping its proportions, when the actions need the room, instead of hiding the share action on crowded pages"
metrics:
  completed: 2026-12-18
---

# Phase 223 Plan 15: Phase close Summary

The phase closes on its local gates and targeted browser runs; the last of them, `--project perm-closed-project`, pulls the whole default suite as its dependencies and passed 1127/1127 over 151 projects at 93191c052. Two defects surfaced in the browser and were fixed: a race in the new perm-front-page Start test (it read Continue's destination mid-redirect), and a 320 px reflow failure the share action caused on question pages with a video (the header reached 334 px; CI's perm-question-video 320 px test). The full suite and the CI evidence move to the milestone close by operator ruling.

## Deviation: operator ruling on the test procedure

Kalle, 2026-12-18 17:57 (Helsinki), relayed by the coordinator during this plan: the full suite runs only at milestone completion (Phase 229); at phase completion only targeted specs run; the CI evidence push is skipped for this phase. So Task 2's full run and Task 3's evidence run are replaced:

- The full run `223-full` had already run (see below); its successor `223-full-2` was stopped by SIGINT to the wrapper on the ruling (exit 130, stack restored, `restore: ok`). Its 3 "interrupted" a11y-smoke tests are the stop itself, not evidence.
- The evidence head had already been pushed (before the ruling; operator-approved) and its CI run finished; it is recorded below as information. No further evidence push was made.

## Task 1: Quality passes and local gates (head 483729eb3, before the fixes)

Comment hygiene: every comment added or changed under apps/, packages/, tests/ in `40c5b0845..HEAD` (793 comment lines) read; no historical narrative, planning reference or reviewer-addressed text found; a grep of the added lines for D-NN, `.planning/`, task ids, phase-plan ids and bare phase/spike references finds none. `hygiene-grep-report.sh --assert-clean` fails tree-wide on rows that predate the phase (section anchors, task ids, decision ids in older files); the phase's added lines contribute none of them. `yarn assert:comment-hygiene` 0 violations. The two fix commits' comments were read too.

Checklist (`.agents/code-review-checklist.md`) against the phase diff:

| Item | Disposition |
| ---- | ----------- |
| Solves the phase's issues | met (FRONT-01..04, BAR-05 plans 01-14) |
| OWASP | met: partner `href` http/https only (`isWebUrl`), links `rel="noopener noreferrer"`, SVG sanitised, uploads checked by bytes, editor actions gated before the form read, RPC exposes only the four images |
| Code style guide | met |
| No `any` | met (grep of added lines: none) |
| No repetition | met |
| Entities documented | met (TSDoc on every new export and component) |
| Repo docs updated | met (223-14) |
| Tracking events | not applicable by decision A8 (share event awaits Phase 228's privacy review) |
| Svelte component guidelines | met |
| Errors handled and logged | met |
| Failing checks | fixed: the two defects below |
| Shared dependents not unduly affected | fixed: the header overflow on question pages (93191c052) |
| WCAG A/AA | met; 1.4.10 reflow restored by 93191c052 |
| Keyboard and screen reader | met (share status polite, partner list labelled, move keeps focus) |
| No hard-coded locale | met (grep of added non-test lines: none) |
| Tests assert behaviour | met |
| Docs in the guides | met (223-14) |
| Comment hygiene | met |
| Commit history / conventions | met; the [db] commits of 223-02 carry the tag as a suffix, the form the branch already uses |
| E2E fixture size | met: `frontPage.ts` 129 lines; `branding.ts` grew by 69 |
| Supabase backend | met: migration 00035 changes one SECURITY DEFINER function, `search_path = ''`, pgTAP 38 in BEGIN/ROLLBACK |
| Supabase adapter | met |
| Edge Functions | not applicable |

Gates:

| Gate | Result |
| ---- | ------ |
| `yarn build` | exit 0 (14/14) |
| `yarn lint:check` | exit 0: turbo lint without `@openvaa/supabase`, then its lint and typecheck with DENO_CERT, then the rest of the chain |
| `yarn format:check` | exit 0 |
| `yarn test:unit` | exit 0 (27/27 tasks; tests 603 + 1050 + infra) |
| `yarn workspace @openvaa/frontend check` | 0 errors, 0 warnings (re-run after the fixes: same) |
| `yarn assert:i18n-catalog-namespaces` | exit 0 |
| `yarn assert:migrations-frozen` | exit 0 |
| `yarn workspace @openvaa/supabase test:db` | PASS, 88 files, 3983 tests (after `yarn db:reset`) |
| `yarn db:lint:sql` | exit 0 |
| `yarn check:schema-equivalence` | EQUAL |
| `yarn db:types` | no diff after a fresh `yarn db:reset` (run straight after test:db it lists the pgTAP helper functions the tests leave behind; not a schema change) |

## Task 2: Browser runs

| Run | Head | Result |
| --- | ---- | ------ |
| `tests/e2e-runs/223-full` | 483729eb3 | not void; 1127 listed, 566 passed, 1 failed, 560 did not run (the perm chain after the failure) |
| `tests/e2e-runs/223-full-2` | 7c75cc370 | stopped on the operator ruling at 219/1127 (exit 130); not evidence |
| `tests/e2e-runs/223-close-perm-front-page` | 7c75cc370 | green 448/448, not void (closure of 43 projects incl. perm-front-page 12, perm-branding-editor 15, perm-branding 14) |
| `tests/e2e-runs/223-close-perm-question-video` | 93191c052 | green 573/573, not void (106 projects incl. perm-question-video 37, perm-front-page 12, perm-branding-editor 15, perm-branding 14, contestant-entry-phone 67) |
| `tests/e2e-runs/223-close-perm-closed-project` | 93191c052 | green 1127/1127, 151 projects, not void, exit 0 (1.2 h). perm-closed-project sits last in the perm chain, so its dependency closure is the whole default suite: this targeted run is in effect a complete green run of the phase head, and matches 222-full-6 (1111) plus the summed deltas (+16) exactly |

223-full also passed perm-branding-editor 15/15 and perm-branding-mail 9/9, and perm-front-page 11/12.

Failures found and fixed:

1. **perm-front-page `Start skips the intro and lands where Continue leads`** (223-full). The dataset hides the questions intro, so `/questions` replaces itself with `/questions/__first__` once mounted; the test read Continue's path after the load event, got the transient `/questions`, and Start's settled `/questions/__first__` then differed. Test fault. Fix 7c75cc370: both paths are read once the first question's answer options show. Green in 223-close-perm-front-page.
2. **perm-question-video `320 px: every video control is reachable without horizontal scrolling`** (CI run 50329487313, e2e-tests and webkit-video; locally it had not run, being behind failure 1). App regression from 223-10: the share action makes three actions on a question page with a video, and the header measured 334 px at 320 px (reproduced on a dev server: menu button 166 px, three 56 px actions; the results link cut off). DaisyUI's `btn` sets `flex-shrink: 0`, so nothing could give. Fix 93191c052: the menu button takes `min-w-0 shrink`, the logo container `min-w-0`, the logo image or SVG scales down with its proportions (`max-w-full object-contain`, `xMinYMid meet`); measured 320 px with the logo at 80 px. Green in 223-close-perm-question-video.

Deltas against 222-full-6 (1111, 148 projects): the listing is 1127 tests and 151 projects: data-setup-perm-front-page +1, perm-front-page +12, data-teardown-perm-front-page +1 (223-12, three new projects), perm-branding-editor 13 -> 15 (+2, 223-13); every other project unchanged. Title pins: perm-front-page's 12 (223-12-SUMMARY), perm-branding-editor's two new tests (223-13-SUMMARY). No test was renamed by this plan.

## Task 3: CI (information only, per the ruling)

Evidence commit 097afa79c (tree of 7c75cc370 without `.planning/`, parent origin/main 340a20070; `git ls-tree 097afa79c .planning` empty), branch `ci-evidence/223-front-pages`, pushed before the ruling under the operator's approval. Run 50329487313: success for docker-image-build, secret-scan, frontend-and-shared-module-validation, node-engine-range-negative-control, dev-seed-integration, infra-validate, skill-drift-check, sql-lint, dependency-audit; failure for:

- e2e-tests and webkit-video: the perm-question-video 320 px test only (failure 2 above, fixed in 93191c052 after this tree).
- e2e-visual: `Voter Results - Desktop` and `- Mobile` only, the expected A10 change (the header share icon). Not re-captured: the evidence push is deferred to Phase 229, and this session cannot download run artifacts (the artifact storage host is not reachable through the proxy). Phase 229 must re-capture those two baselines from its CI run, after checking the diff shows only the header.

## Commits

- 7c75cc370 fix(223-15): read Continue's destination only once the first question shows
- 93191c052 fix(223-15): the header logo shrinks so the top bar fits 320 px

## Known Stubs

None.

## Self-Check: PASSED

- Files: 223-15-SUMMARY.md, Header.svelte, AppLogo.svelte, perm-front-page.spec.ts present.
- Commits 7c75cc370 and 93191c052 in the history and on origin feat/voter-production-readiness; evidence commit 097afa79c on origin ci-evidence/223-front-pages.
- Run dirs 223-full, 223-full-2, 223-close-perm-front-page, 223-close-perm-question-video, 223-close-perm-closed-project present; no VOID marker in any.
