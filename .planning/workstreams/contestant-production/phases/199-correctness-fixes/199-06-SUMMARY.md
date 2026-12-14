---
phase: 199-correctness-fixes
plan: 06
subsystem: frontend-i18n
tags: [i18n, paraglide, intl-messageformat, overrides, placeholders]
requires: ["199-01", "199-02", "199-03", "199-05"]
provides:
  - "withEmptyDefaults(params): read-through Proxy answering '' for absent string keys (then and symbols pass through)"
  - "t() renders an omitted or nullish parameter of a compiled message as ''"
  - "getOverride fills omitted ICU arguments with '' from the AST, keeps HTML tags literal, and returns undefined (Paraglide fallback) on a missing date/time argument or a parse/format error"
  - "catalogue guard: every compiled message x locale with no inputs renders neither `undefined` nor a raw `{name}`"
affects: [apps/frontend/src/lib/i18n]
tech-stack:
  added: []
  patterns: ["Proxy default for missing message params", "argument collection from IntlMessageFormat.getAst() with recursion into options and tag children"]
key-files:
  created:
    - apps/frontend/src/lib/i18n/utils/emptyParams.ts
    - apps/frontend/src/lib/i18n/tests/wrapper.test.ts
    - apps/frontend/src/lib/i18n/tests/emptyParams.test.ts
  modified:
    - apps/frontend/src/lib/i18n/wrapper.ts
    - apps/frontend/src/lib/i18n/overrides.ts
    - apps/frontend/src/lib/i18n/tests/overrides.test.ts
    - apps/frontend/src/lib/i18n/tests/compiledMessages.test.ts
decisions:
  - "FIX-10: t() passes withEmptyDefaults(params) to the compiled message, so an omitted or nullish parameter renders ''"
  - "FIX-10 / DISC-10-A: getOverride returns undefined (debug log) on an override parse/format error, so t() falls back to the Paraglide message"
  - "FIX-10 / DISC-10-B: a missing date/time argument in an override returns undefined (fallback), not '' (which would format as the epoch)"
  - "FIX-10: overrides are parsed with ignoreTag: true, so HTML in an override is literal text; without it every HTML override would fail to parse and be dropped by the fallback"
metrics:
  duration: "about 60 min (about 5 min waiting on the shared lock, 42 min of locked E2E)"
  completed: 2026-11-29
requirements-completed: [FIX-10]
---

# Phase 199 Plan 06: No `undefined` or raw placeholder for a missing translation parameter Summary

Both lookup paths of `t()` now fill a missing parameter with `''`. Compiled Paraglide messages get `withEmptyDefaults(params)`, a read-through Proxy. Runtime overrides collect their argument names and kinds from the ICU AST and fill each absent one. An override that cannot be parsed or formatted, or that lacks a date/time argument, returns `undefined`, so `t()` falls back to the compiled message instead of showing raw ICU. A catalogue-wide guard calls every compiled message in every locale with no inputs and finds neither `undefined` nor a raw `{name}`.

## Tasks and commits

| Task | Commit | Subject |
|------|--------|---------|
| 1 RED | 0ea87f2af | test(199-06): add failing wrapper tests for an omitted message parameter |
| 1 GREEN | 722a8d6d9 | feat(199-06): render an omitted message parameter as an empty string |
| 2 RED | 2bd059880 | test(199-06): add failing override argument-fill tests and the catalogue guard |
| 2 GREEN | ffb37673b | fix(199-06): fill omitted override arguments and fall back on an unusable override |

Plan start commit: 3692ecee2.

## Task 1 evidence

- **RED:** `cd apps/frontend && yarn vitest run src/lib/i18n/tests/wrapper.test.ts` gave 2 failed and 2 passed:
  - "renders an omitted parameter as an empty string": received `Hello undefined!`.
  - "renders a null parameter as an empty string": received `Hello null!`.
  - The given-parameter and selector catch-all cases passed in RED, as expected.
- **GREEN:** `yarn vitest run src/lib/i18n/` passed 7 files, 1413 tests. The `withEmptyDefaults` unit cases are in the sibling file `tests/emptyParams.test.ts`.
- **Acceptance greps:**
  - `grep -c "withEmptyDefaults(params)" apps/frontend/src/lib/i18n/wrapper.ts`: 1.
  - `grep -cE "'en'|\"en\""`: 0 in `tests/wrapper.test.ts`, `utils/emptyParams.ts` and `tests/emptyParams.test.ts`.
- `withEmptyDefaults` is imported by path. It is not added to `utils/index.ts`.

## Task 2 evidence

- **Compiled tree:** `src/lib/paraglide/messages/_index.js` was already present in the worktree, built by the earlier plans' build. `paraglide:compile` was not re-run, and the catalogue guard ran against that tree. It did not skip: it runs 1531 cases in `compiledMessages.test.ts`.
- **RED:** `yarn vitest run src/lib/i18n/tests/overrides.test.ts` gave 7 failed and 7 passed. The failing cases:
  - "returns undefined on an ICU parse error, so t() falls back to the message" (the rewritten case)
  - "fills an argument omitted from the params with an empty string"
  - "fills only the arguments the params omit"
  - "formats a plural with its count omitted, leaving no placeholder"
  - "reaches the catch-all of a select with its selector omitted"
  - "fills an argument nested in a select option"
  - "returns undefined when a date argument is omitted, so t() falls back to the message"
  - The argument-free apostrophe case (`It's fine`) passed in RED. The old code already returned it unchanged.
- **Catalogue guard:** it passes once Task 1 is in. To show that it bites, a scratch run swapped `withEmptyDefaults({})` for `{}`. That gave **62 failed** and 1469 passed. The swap was reverted before the commit, and `grep -c "withEmptyDefaults({})"` prints 1.
- **GREEN:**
  - `yarn vitest run src/lib/i18n/`: 7 files, 2179 tests passed. This includes the HTML-tag case added in the GREEN commit (see Deviation 1).
  - The whole frontend unit suite, `yarn vitest run`: 343 files passed and 1 skipped; 9692 tests passed and 33 skipped.
  - `yarn check`: 2484 files, 0 errors, 0 warnings.
  - eslint and prettier are clean on `src/lib/i18n`.
- **Acceptance greps:**
  - `returns raw template on ICU parse error`: 0.
  - `setOverrides\('[a-z]{2}'`: 0.
  - `getAst` in overrides.ts: 2.
- **Comment hygiene:** `git diff 3692ecee2 -- apps/frontend/src tests/tests | grep -E '<plan pattern>'` prints nothing.

### Targeted-project derivation

The output is in `/tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/199-06/derive.txt` and `/tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/199-06/projects.txt`.

- (a) `git grep -lE "from '\$lib/i18n'|i18n/wrapper|getAppContext|getComponentContext" -- apps/frontend/src/routes ':!*test*' | wc -l` prints **5**. That is narrow, because route files reach `t` through the app-specific contexts (`getVoterContext`, `getContestantContext`, `getAdminContext`), which carry `t` from the i18n context. A broader grep, `git grep -lE "get[A-Za-z]*Context\(\)" -- 'apps/frontend/src/routes/*.svelte' | wc -l`, prints **55**, against 45 `+page.svelte` files.
- `git grep -l "t(" -- apps/frontend/src/routes/+layout.svelte` prints `apps/frontend/src/routes/+layout.svelte`. The lines it matches are `initI18nContext();` (line 48), `initComponentContext();` (line 49) and `initDataContext();` (line 50): the root layout initialises the i18n context that every page's `t` comes from.
- (b) Every spec therefore reaches `t()`.
- (c) `cd tests && npx playwright test --list --reporter=json` lists 760 tests in 130 projects: 758 non-probe tests plus `_probes` 2. That is the last full-listing count, 758 (750 + 199-03 +4 + 199-01 +4).
- The targeted set is every spec project of the suite: every listed project except `auth-setup`, `storage-cleanup`, `_probes` and the `data-setup-*` / `data-teardown-*` projects, which run as dependencies.

### E2E: one locked closure run after the last code commit

Before the run, `git status --porcelain -- apps packages tests` was empty (the in-lock check printed nothing) and HEAD was ffb37673b, the plan's last code commit. No plan in this worktree had an open red window: 199-01 to 199-05 are complete, with their fixes committed, and this plan's red windows were unit-only and closed by ffb37673b. The command, exactly as run (lock acquired at about 03:30 UTC):

```
cd /home/user/vaa-wt/p199 && flock -o "$HOME/.openvaa-e2e-v2.lock" bash -c 'cd /home/user/vaa-wt/p199 && git status --porcelain -- apps packages tests && git rev-parse --short HEAD && (yarn db:stop >/dev/null 2>&1 || true) && openvaa-stack-up && tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/199-06-perm-closed-project --no-db-reset --no-watch --project perm-closed-project' > /tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/199-06/run.log 2>&1; echo "exit=$?" >> /tmp/claude-0/-home-user/ad39161c-a3ea-45b1-89b3-06be3aa73deb/scratchpad/199-06/run.log
```

- **GREEN** (`tests/e2e-runs/199-06-perm-closed-project`), on HEAD ffb37673b (`head` file ffb37673b2d6…):
  - `wrapper-exit` 0, **758 passed** (41.0 min).
  - `results.json` stats: expected 758, unexpected 0, flaky 0, skipped 0.
  - Preflight: 0 failures, 1 success. There is no `VOID-host-suspend.txt`. The shared-stack restore was ok.
- **A tree change during the run.** Another agent in this worktree committed 4a0ce8b9e `style(199-02): separate the steps 12-13 header from its comment` at 03:33:08 UTC, two minutes after the run started (03:31:04Z). It adds one blank line to `tests/tests/specs/contestant/contestant-journey.spec.ts`. Playwright had already collected and compiled the specs at start-up, and the change is whitespace only, so the run's evidence stands for HEAD ffb37673b. The tree at 4a0ce8b9e differs from it only by that blank line. The closing full run (199-07) runs on the later tree.
- The run printed one setup warning: the `perm-organization-editing` seed found 2 candidates and 2 organizations in the E2E project that it does not own. No test failed. The warning is recorded only.

## Test-count deltas and title pins

- This plan's delta is **0 in every project**. Its tests are all vitest; no spec or fixture changes, and no E2E titles change.
- **Expected total:** the last full listing (750), plus 199-03's +4 (contestant-entry-phone) and 199-01's +4 (perm-unnominated-entities), plus 199-02's, 199-04's, 199-05's and this plan's 0, each from its SUMMARY in HEAD. That gives 758.

## Deviations from Plan

### Auto-fixed issues

**1. [Rule 1 - Bug] HTML overrides would have been dropped.**
- **Found during:** Task 2 GREEN.
- **Issue:** as the plan writes it, `new IntlMessageFormat(template, locale)` parses HTML tags as ICU tags. A plain `<p>…</p>` override fails to parse with `INVALID_TAG` (checked with a scratch script). Under the new parse-error → `undefined` rule, every HTML override, even one without arguments, would silently fall back to the compiled message. Many `dynamic.*` texts are HTML.
- **Fix:** parse with `{ ignoreTag: true }`, so tags are literal text. `collectArguments` also recurses into tag `children`, for completeness. A test case is added to the GREEN commit: `<p>Custom</p>` is returned as written, and `<p>Hi {name}</p> <a href="x">link</a>` formats with and without `name`.
- **Files:** `overrides.ts`, `tests/overrides.test.ts`.
- **Commit:** ffb37673b.

**2. [Rule 2] `getOverride` treats an explicitly `null`/`undefined` parameter as omitted.** Nullish params are filtered out before the fill, matching the Proxy's behaviour on the Paraglide path. This is pinned by `{ name: 'A', other: null }` → `'Hi A and !'`.

### Orchestrator-sanctioned changes

**3. Lock substitution.** Every `flock "$HOME/.openvaa-e2e.lock" …` in the plan ran as `flock -o "$HOME/.openvaa-e2e-v2.lock" …`, in the orchestrator's one-shell form (`yarn db:stop`, then `openvaa-stack-up`, then the wrapper, all inside one locked `bash -c`). There was no separate `openvaa-stack-up` command.

**4. One closure run instead of one run per project.** The derived set is every spec project. `--project perm-closed-project` pulls in all 758 non-probe tests through its dependency closure; 199-04 and 199-05 measured this. So one run covers the whole derived set. Per-project runs would have been about 60 serial runs, each restarting the shared stack, which the prompt forbids ("never make two whole-suite-sized runs where one would do"). This run is **not** the phase's closing full run; that is 199-07's.

**5. Paths.** Commands ran in `/home/user/vaa-wt/p199`. The plan's `<verify>` blocks name `/home/user/voting-advice-application`.

**6. Unit cases file.** The `withEmptyDefaults` unit cases live in the sibling file `tests/emptyParams.test.ts`, which the plan allows.

## Threat model

- **T-199-10 (mitigated):** only `''` is filled for missing arguments. An unparseable or unformattable template falls back to the compiled message, and HTML stays literal, as before (formerly it was returned raw when there were no params).
- **T-199-11 (mitigated):** `then` and symbol keys pass through the Proxy, as `emptyParams.test.ts` pins.
- **T-199-12 (accepted):** a broken override logs its key and the error at debug level.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: apps/frontend/src/lib/i18n/utils/emptyParams.ts, apps/frontend/src/lib/i18n/tests/wrapper.test.ts, apps/frontend/src/lib/i18n/tests/emptyParams.test.ts, apps/frontend/src/lib/i18n/wrapper.ts, apps/frontend/src/lib/i18n/overrides.ts, apps/frontend/src/lib/i18n/tests/overrides.test.ts, apps/frontend/src/lib/i18n/tests/compiledMessages.test.ts
- FOUND commits: 0ea87f2af, 722a8d6d9, 2bd059880, ffb37673b
- FOUND run dir: tests/e2e-runs/199-06-perm-closed-project (wrapper-exit 0, 758/758)

## Orchestrator record

- **REQUIREMENTS.md:** tick FIX-10.
- **ROADMAP.md:** phase 199, plan 199-06 complete.
- **STATE.md:**
  - Add the decision: "FIX-10: `t()` passes `withEmptyDefaults(params)` (a Proxy answering `''` for absent string keys; `then` and symbol keys pass through) to compiled Paraglide messages. `getOverride` parses once with `ignoreTag: true`, fills every ICU argument the params omit with `''` from `getAst()`, returns a template without arguments as written, and returns `undefined` on a missing date/time argument or a parse/format error, so `t()` falls back to the compiled message. A catalogue guard in `compiledMessages.test.ts` holds every compiled message in every locale to this."
  - Record the metric: 199-06, about 60 min, 2 tasks (4 commits), 7 files.
- **Test-count deltas for sibling plans and the phase-closing run to sum:** 0 in every project. A green closure run at HEAD ffb37673b covered 758/758 in `tests/e2e-runs/199-06-perm-closed-project`.
