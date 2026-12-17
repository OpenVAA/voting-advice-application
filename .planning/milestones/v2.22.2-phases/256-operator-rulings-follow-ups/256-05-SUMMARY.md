---
phase: 256-operator-rulings-follow-ups
plan: 05
subsystem: phase close (gates, full E2E run, todo ledger, records)
tags: [gates, e2e, full-run, todos, akita]
requires:
  - phase: 256
    plan: 04
    provides: "the last code-carrying tip of the phase (cf5ea00d1) and the four plans' e2e_test_delta values"
provides:
  - "every gate green at cf5ea00d1"
  - "tests/e2e-runs/256-final: 1034/1034 in 139 projects, identities equal to 255-final's"
  - "the three resolved todos in .planning/todos/completed/ with resolves_phase: 256"
  - "origin/akita-ship-wip fast-forwarded to the green tip"
affects: []
tech-stack:
  added: []
  patterns: []
key-files:
  created:
    - .planning/workstreams/test-speed-debt/phases/256-operator-rulings-follow-ups/256-05-SUMMARY.md
  modified:
    - .planning/todos/completed/2026-12-15-inlang-plugins-without-the-cdn.md
    - .planning/todos/completed/2026-12-15-getlinktext-heuristic-without-suffix-list.md
    - .planning/todos/completed/2026-12-15-demo-election-name-derives-its-year.md
    - .planning/workstreams/test-speed-debt/STATE.md
    - .planning/workstreams/test-speed-debt/ROADMAP.md
    - .planning/workstreams/test-speed-debt/phases/256-operator-rulings-follow-ups/256-VALIDATION.md
key-decisions:
  - "The full run used exactly the orchestrator's command line, without --vite-debug, which 255-final had; e2e-timing's vite:time figures are therefore absent and the timing comparison is reported, not judged"
  - "No gate was red, so no fix commit was made and the full run is judged at the gate tip itself"
requirements-completed: [SC-1, SC-2, SC-3, SC-4, SC-5, SC-6]
e2e_test_delta: 0
judged_run: tests/e2e-runs/256-final
metrics:
  duration: "about 85 min (56 min of it the full run)"
  completed: 2026-12-15
---

# Phase 256 Plan 05: Gates, the full run 256-final, the ledger Summary

**Every gate is green at `cf5ea00d1`. The full run `256-final`, made without `--project`, is 1034/1034 in 139 projects with an identity multiset equal to `255-final`'s, in 55.2 min of Playwright time against 54.8. The three resolved todos moved to `completed/` with `resolves_phase: 256`. The embedding todo stays pending with `needs_decision: yes`. `origin/akita-ship-wip` was fast-forwarded to the green tip.**

## Tasks

| Task | Name | Commit |
|------|------|--------|
| 1 | Every gate | none (no gate was red) |
| 2 | The full run `256-final` against `255-final` | none (evidence in `tests/e2e-runs/256-final`, not committed) |
| 3 | The todo ledger, STATE, ROADMAP, akita, push | the records commit |

## Task 1: every gate

The planning-reference baseline was measured from `git archive ceaa24c27` in a throwaway index under the scratchpad: `PLANNING_REFS_BASE=0`.

All gates ran in sequence at `cf5ea00d1` from a clean tree. Logs are in `/tmp/claude-0/s/265529498115/scratchpad/256-05/gates/`.

| Gate | Exit | Time | Note |
|---|---|---|---|
| `yarn install --immutable` | 0 | 2 s | |
| `yarn dedupe --check` | 0 | <1 s | |
| `yarn build` | 0 | 17 s | 14 tasks, 12 cached |
| `yarn format:check` | 0 | 47 s | |
| `yarn typecheck` | 0 | 45 s | 25 tasks |
| `yarn lint:check` | 0 | 61 s | |
| `yarn test:unit` | 0 | 184 s | 27 tasks |
| `yarn workspace @openvaa/frontend check` | 0 | 29 s | 3931 files, 0 errors, 0 warnings |
| `yarn workspace @openvaa/supabase typecheck` | 0 | <1 s | |
| `yarn workspace @openvaa/supabase test:db` | 0 | 25 s | 87 files, 3934 tests, PASS |
| `yarn db:lint:sql` | 0 | 3 s | |
| `yarn lint:workflows` | 0 | 2 s | |
| `yarn report:planning-refs` | 0 | 1 s | 0 findings, at most the base's 0; the two vendored bundles are excluded by name |

**Comment hygiene.** Every comment line added in `git diff ceaa24c27..HEAD -- apps packages tests infra` was read, excluding the vendored bundles and `yarn.lock`. There are 39 lines (counting each TSDoc line), in the comments of `assertCompiledMessages`, `instanceMessages`, `inlangModules.test.ts`, `InfoAnswer`, `linkText.ts`, `InfoAnswer.ssr.test.ts`, `default.ts` and `defaultElectionName.test.ts`. None of them holds history, a planning reference or a note to the reviewer.

## Task 2: the full run `256-final`

Before the run, `openvaa-stack-up` brought the stack up with all four functions answering 200. `clean-raw.sh` found no stale raw DROP rule. The command was `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/256-final --no-db-reset --no-watch`, started at 2026-12-15T12:35:09Z and ended at 13:30:59Z. Nothing in the working tree was touched while it ran. Its stdout is copied into the run directory as `wrapper-stdout.log`.

| Check | Result |
|---|---|
| directory | `tests/e2e-runs/256-final`, the first and only full run; no `256-final-N`, no `x-` directory |
| `wrapper-exit` | 0 |
| `VOID-host-suspend.txt` | absent |
| `head` | `cf5ea00d1`, the gate tip itself |
| `worktree-status.txt` | empty (0 bytes) |
| full-suite proof | `wrapper-stdout.log`: `e2e-run.sh: npx playwright test -c …/tests/playwright.config.ts …/tests --grep-invert @probe --reporter=html,json`, with no `--project=` |
| `e2e-evidence.mjs` | total 1034, passed 1034, failed 0, flaky 0, skipped 0, didNotRun 0 |
| results per test | every test has exactly one result |
| projects | 139; every project's count equals `255-final`'s `byProject` (0 differing, none missing) |
| identities | the sorted multiset of (project, file, suite path, title) from `results.json` is equal to `255-final`'s (1034 = 1034) |
| restore | ok (db:stop 6 s, db:start 12 s, four functions 200, ports 8777 and 9443 free) |

**Expected total (D-21).** The sum of `e2e_test_delta` is 0, from 256-01 (0), 256-02 (0), 256-03 (0) and 256-04 (0). The expected total is 1034 + 0 = 1034. No plan recorded a pin change, so the identity multiset is expected to equal `255-final`'s, and it does.

**Judgement: green, judged against `255-final`.**

**Timing (reported, not a criterion).**

| | 256-final | 255-final | 254-final |
|---|---|---|---|
| Playwright | 55.2 min | 54.8 min | 60.9 min |
| wrapper wall | 55.8 min | 55.5 min | 61.7 min |
| summed test busy time | 6340 s | 6314 s | 7186 s |

- The median per-project busy-time ratio against `255-final` is 1.004, over 54 projects above 5 s. The range runs from 0.89 for `client-error-reporting` to 1.14 for `perm-localisation-positive`.
- The six busiest projects run at 0.97-1.04: `admin-contestants` 1.01, `perm-contestant-nominations` 1.01, `admin-nomination-review` 1.00, `a11y-smoke` 1.04, `contestant-identity-provider` 0.97 and `contestant-entity-selection` 1.03.
- `e2e-timing.mjs --reference tests/e2e-runs/255-final` reports: not void, deps changed 0, reloading 0, cold-reopen 0, and one forced re-optimisation line (as in 255-final). The 0-150 s median ratio is 0.96, with 3 slots at 64 % utilisation.
- It reports 0 `vite:time` lines because this run had no `--vite-debug` (see Deviations).

## Task 3: the todo ledger

| Item | Plan | Outcome | Commits | Evidence |
|---|---|---|---|---|
| 1. inlang plugins without the CDN | 256-01 | Done: the bundles are vendored in `apps/frontend/i18n-plugins/` with `PROVENANCE.json` and a hash guard. The compile and build work offline and are byte-identical to the online build. Turbo hashes the bundles. Todo closed. | `126ff7e64`, `64f833a20`, `8ee44d394`, `9853f7fc3`, `43f50c46f`, `4ba576474` | `256-01-voter-locale-prefix` 5/5; `256-final` |
| 2. `getLinkText` without the suffix list | 256-02 | Done: a heuristic with eleven two-part suffixes and `punycode`. `InfoAnswer`'s link list is in the SSR HTML. `tldts` is out of the frontend, and the client went from 910,815 to 799,129 B gzip. Todo closed. | `e4e114c90`, `52306b92e`, `8750e84ae`, `563d167c0`, `32de0f2b3` | `256-02-perm-closed-project` 1034/1034; `256-final` |
| 3. demo election name takes its year | 256-03 | Done: `ELECTION_YEAR = SEED_ELECTION_DATE.slice(0, 4)`. Todo closed. | `8908e4adb`, `19e82ad14`, `1bc7d0c21` | dev-seed unit pin; no run (no gate project seeds `default`); `256-final` |
| 4. Voter App embeddable (spike) | 256-04 | Spike done (Chromium measured; Firefox and Safari documented, not measured). The todo stays pending with `needs_decision: yes` and `resolves_phase: null`, and the decision is the operator's. | `cf5ea00d1` | `256-SPIKE-EMBEDDING.md` |

Each closed todo now has `resolves_phase: 256`. It was set on the inlang todo, which had `resolves_phase: null`, and added before `triage:` on the other two. Each closed todo's resolution also gained a `Full run` line naming `256-final`. The `triage:` blocks were kept, and each already had `needs_decision: no`.

## Restack note

This note gathers 256-01..03 for v2.20 (`feat/voter-production-readiness`), v2.21 (`feat/admin-content-editing`) and `feat/multi-tenant-foundations`. 256-04 and 256-05 change no product file.

- **256-01 (inlang):**
  - `apps/frontend/project.inlang/settings.json` (v2.21 and multi-tenant change its `pathPattern` lines): re-apply only the `modules` hunk, from the two jsDelivr URLs to `./i18n-plugins/plugin-message-format.js` and `./i18n-plugins/plugin-m-function-matcher.js`.
  - `apps/frontend/tsconfig.json` (v2.20 and multi-tenant): keep both sides' `include` additions, plus `"scripts/i18n/inlangModules.test.ts"`.
  - `.prettierignore` (multi-tenant): re-apply the comment and the `apps/frontend/i18n-plugins/*.js` line after `apps/frontend/project.inlang/`.
  - `assertCompiledMessages.ts` and `.test.ts` (multi-tenant adds them at the `ceaa24c27` content): take this branch's version.
  - `apps/frontend/i18n-plugins/` comes along unchanged.
  - Re-run `npx vitest run scripts/i18n/` in `apps/frontend`, `yarn workspace @openvaa/frontend lint`, `yarn assert:comment-hygiene`, `yarn report:planning-refs` and the dev-seed `turboBuildInputsGate` test.
- **256-02 (`getLinkText`), shared with v2.20 only:**
  - `InfoAnswer.svelte`: keep the split imports (`checkUrl` from `links.ts`, `getLinkText` from `linkText.ts`), the one-parameter `formatLinkListItem` and the plain `{@html sanitizeHtml(…)}` link-list branch.
  - `InfoAnswer.svelte.test.ts`: keep the synchronous `render(items)` cases.
  - 254-08's lazy-block instructions are void.
  - `apps/frontend/package.json` and `yarn.lock`: drop `tldts` from the frontend, then re-run `yarn install` and `yarn dedupe --check`.
  - Regenerate the InfoAnswer docs page with `yarn docs:components`.
- **256-03 (demo name):**
  - v2.20 and multi-tenant change other lines of `packages/dev-seed/src/templates/default.ts`, so a clean merge is expected.
  - If a branch's file is taken whole, re-apply the `ELECTION_YEAR` constant and the two template-literal names.
  - Re-run `yarn workspace @openvaa/dev-seed test:unit`.

## Deviations from Plan

**1. [Run flag] No `--vite-debug`.** `255-final` had `--vite-debug`. This run used the plan's and the orchestrator's command line, which omits it, so `e2e-timing.mjs` reports 0 `vite:time` lines and no crawl end. The flag adds logging only and is no judgement criterion. The timing comparison is still reported.

**2. [Record] A missing Session Continuity line for 256-02 was added to STATE.md.** The plan asks for a line per plan, and 256-02's was missing.

No other deviation. No gate was red and no run was red, killed or void, so there is no `x-` directory.

## Self-Check: PASSED

- `tests/e2e-runs/256-final/{wrapper-exit,summary.json,results.json,wrapper-stdout.log}` exist.
- All commits listed in the ledger are in `git log`.
- The three todos are in `.planning/todos/completed/`, and the embedding todo is in `pending/`.
