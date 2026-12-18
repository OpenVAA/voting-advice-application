---
phase: 268-per-project-locale-subsets
plan: 11
subsystem: e2e-harness
tags: [i18n, multi-tenant, e2e, locale-subset, wrapper]
requires: [268-02 (`projects.locales`, `resolve_email_variables` inside the subset), 268-03 (10 s memo), 268-04 (custom-project strategy, 307 prefix redirect, HTML root attributes), 268-05 (switcher on the project's list), 268-06 (admin readiness and forms on the subset), 268-08 (hidden-translation filter), 268-09 (mail locale)]
provides:
  - "Playwright project `perm-locale-subset` (6 tests), after `perm-closed-project`, self-seeding"
  - "dev-seed template `perm-locale-subset` (prefix `e2e-perm-locale-subset-`)"
  - "`SupabaseAdminClient.setProjectLocales(locales | null, defaultLocale)` in the tests' admin client"
  - "global setup restores the E2E project to `locales = NULL, default_locale = 'en'` on every run"
  - "`tests/scripts/e2e-run.sh --no-deps` (only with `--project`; refused alone with exit 2 before any side effect; `no_deps=1` in `env-posture.txt`)"
  - "`tests/tests/utils/e2eRunNoDeps.test.ts`"
affects: [268-12 (docs name the project and the flag), 268-13 (expected delta +6 in `perm-locale-subset`; reject any `no_deps=1` run as targeted evidence)]
tech-stack:
  added: []
  patterns: [terminal-node-plus-one Playwright project, self-seeding spec for `--no-deps` iteration, poll a fresh HTML root after each run-time settings change]
key-files:
  created:
    - tests/tests/specs/perm/perm-locale-subset.spec.ts
    - packages/dev-seed/src/templates/e2e/perm/perm-locale-subset.ts
    - tests/tests/utils/e2eRunNoDeps.test.ts
  modified:
    - packages/dev-seed/src/templates/index.ts
    - tests/tests/utils/supabaseAdminClient.ts
    - tests/global-setup.ts
    - tests/playwright.config.ts
    - tests/scripts/e2e-run.sh
    - tests/README.md
    - .planning/workstreams/multi-tenant/restack/E2E-EXPECTED.json
decisions:
  - "The spec runs in Playwright's default mode, not `serial`: its tests are independent (each starts from `beforeAll`'s state, test 3 puts the subset back), and under `serial` the planted control would have failed test 1 and skipped the other five, so it could not show each test red. File order is kept by `fullyParallel: false`. Pending operator review (reversible)."
  - "`html[data-locales]` is asserted in pool order (`en,fi`, `en,fi,sv`), not the plan's literal `fi,en`: operator round Q7 ★ lists offered locales in `supportedLocales` order, and `effectiveProjectLocales` does exactly that. Pending operator review (reversible)."
  - "The default's own prefix is requested as `/fi` (and `/fi/privacy?x=1`), not `/fi/`: SvelteKit first answers `/fi/` with its own 308 trailing-slash redirect, then `/fi` with the locale 307. Pending operator review (reversible)."
  - "Criterion 3's mail goes through `send-email` (the `candidate-mail` path), sent by the spec's project admin: `resolve_email_variables` admits the candidate's stored `sv` only inside the subset, so the `fi` template is sent. Pending operator review (the plan offered this path first)."
  - "Admin pages are driven under `/en/…` (the English login, list and editor), so the fixtures' English strings hold while the project's default is `fi`; the voter and contestant pages are driven unprefixed, in Finnish. Pending operator review (reversible)."
  - "The spec pre-clears `test-`, `e2e-perm-` and `e2e-bankauth-` before seeding and asserts its election is then the project's only one (see Deviation 3). Pending operator review (reversible)."
metrics:
  duration: ~2 h 55 min (of which ~2 h 10 min two whole-suite runs)
  completed: 2026-12-17
---

# Phase 268 Plan 11: The per-project locale subset, end to end Summary

One Playwright project, `perm-locale-subset`, proves TEN-05's criteria in a real browser on the E2E project. With the subset set to `fi, en` and the default to `fi`, the front page is served in Finnish without a prefix, and the switcher offers exactly Suomi and English. `/fi` and `/sv/…` answer 307 to the unprefixed path. A description stored only in Swedish is hidden, and comes back, with the stored JSON unchanged, when `sv` is offered again. A question named only in Finnish and English is ready to publish. A candidate whose stored locale is `sv` is mailed in Finnish. A signed-in candidate's profile offers only the subset. The project runs after `perm-closed-project`, so after every other spec. It seeds its own data, and it is restored twice: by its `afterAll` and by every run's global setup. The wrapper gained `--no-deps` for iterating on such a spec. That flag is refused without `--project`.

## Operator round and standing decisions

- Every item is at ★: Q5 (10 s memo, polls up to 30 s), Q8 (a single self-seeding project after `perm-closed-project`, two restore layers), P3 (red first through a planted null reader and a `--no-deps` run), P5 (307 for the default's prefix and for a prefix outside the subset).
- Standing decision (Kalle): compiled locales outside the pool (da, et, fr, lb) redirect to the default, and E2E tests use only offered languages. The spec uses `en`, `fi` and `sv`. `sv` is in the pool and outside the project's subset.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Template, harness hooks, `--no-deps`, Playwright project | `114f10990` | template + registration, `supabaseAdminClient.ts`, `global-setup.ts`, `playwright.config.ts`, `e2e-run.sh`, `tests/README.md`, `e2eRunNoDeps.test.ts` |
| 2 | The spec, red under a planted control, then green | `d9b60ffab` | `perm-locale-subset.spec.ts` |
| 3 | Targeted whole-suite run (fix of its first red) | `256c0393a` | `perm-locale-subset.spec.ts` |

## The spec's tests (N = 6, all in `perm-locale-subset`)

1. `the front page is served in the default without a prefix, and the switcher offers exactly the subset`
2. `the default’s own prefix and a prefix outside the subset answer 307 to the unprefixed path`
3. `a description stored only in a locale outside the subset is hidden, and shown again when the locale is offered`
4. `a question named in the subset’s locales only is ready to publish`
5. `a candidate whose stored locale is outside the subset is mailed in the default, and a page under that prefix lands unprefixed`
6. `a signed-in candidate meets only the subset on the profile page`

The describe is `a project that offers a subset of the locales`. Each test first polls a fresh `GET /` until the HTML root shows `lang`, `data-default-locale` and `data-locales` for the expected routing (30 s ceiling, no sleeps). Test 3 polls after each of its two subset changes and sets `test.setTimeout(TIMEOUTS.testMax * 2)`, with a `reason:` comment.

## Red first

- **`e2eRunNoDeps.test.ts`:** run before the wrapper knew the flag, both cases failed. Case 1 got stderr `e2e-run.sh: unknown argument '--no-deps'`, exit 2 and no run directory; its assertion on `--no-deps needs --project` failed. Case 2 found no usage line. I then added the parser case and the refusal in one edit, and both passed. The wrapper never ran with the flag parsed but not refused. `bash tests/scripts/e2e-run.sh --run-dir /tmp/x-26811 --no-deps` exits 2 and creates no directory. (`/tmp/x` existed from an earlier session, so I checked a fresh path.)
- **The spec, planted control (P3 ★):** `createProjectLocalesReader` answered a reader whose `getProjectLocaleSettings` resolves `null`, so every request got the static fallback. In `tests/e2e-runs/268-11-red-control` all 6 tests failed: 0 passed, 6 unexpected. Each failed at its first assertion, the routing poll: `the front page is not yet served with {"lang":"fi","defaultLocale":"fi","locales":"en,fi"}`, because the fallback serves `en` with every locale. The poll comes before each test's content assertions, so this run proves the poll, not each later assertion. I reverted with `git checkout -- apps/frontend/src/lib/server/i18n/projectLocales.ts`, and `git status` was clean for that file.
- **The fix of Task 3 (the single-election guard):** I planted an election `e2e-stray-planted-el` and an election `e2e-bankauth-idp-planted-el` in the E2E project. In `268-11-guard-red-no-deps`, `beforeAll` failed on the guard, naming only the stray election, so the identity-provider-prefixed one had been cleared; the five other tests were skipped, as a failed `beforeAll` skips them. I then removed the stray election and planted the identity-provider election again: `268-11-guard-green-no-deps` passed 6/6, and the planted row was gone afterwards.

## E2E runs

Before every run, no other `e2e-run.sh` or Playwright process was running, Supabase was up, and the `.env` keys equalled `supabase status -o env`. The schema check passed: `projects.locales`, `set_project_locales` and migration `00042` were applied, so no reset was needed. I made one run at a time, and each restored the shared stack (`restore: ok`).

| Run dir | head | exit | void | no_deps | expected / unexpected / skipped / flaky | role |
| ------- | ---- | ---- | ---- | ------- | --------------------------------------- | ---- |
| `268-11-red-control` | `114f10990` + spec + plant | 1 | no | 1 | 0 / 6 / 0 / 0 | red control (iteration) |
| `268-11-green-no-deps` | `114f10990` + spec | 1 | no | 1 | 5 / 1 / 0 / 0 | iteration: `/fi/` answered 308 (Deviation 2) |
| `268-11-green-no-deps-2` | `114f10990` + spec | 0 | no | 1 | 6 / 0 / 0 / 0 | green without dependencies (iteration) |
| `268-11-perm-locale-subset` | `d9b60ffab` | 1 | no | 0 | 1126 / 1 / 0 / 0 | targeted whole-suite run, red (Deviation 3) |
| `268-11-guard-red-no-deps` | `d9b60ffab` + fix | 1 | no | 1 | 0 / 1 / 5 / 0 | guard red on a planted stray election (iteration) |
| `268-11-guard-green-no-deps` | `d9b60ffab` + fix | 0 | no | 1 | 6 / 0 / 0 / 0 | guard green with a planted identity-provider election (iteration) |
| **`268-11b-perm-locale-subset`** | **`256c0393a`** | **0** | **no** | **0** | **1127 / 0 / 0 / 0** | **the plan's targeted evidence** |

The `no_deps=1` runs are iterations, not evidence. The evidence is `tests/e2e-runs/268-11b-perm-locale-subset`. Its exit and wrapper-exit are 0, and it has no void marker. Results: 1127 expected, 0 unexpected, 0 skipped, 0 flaky, so none failed and none did not run. The only dirty path was `E2E-EXPECTED.json`, which no test reads. Afterwards the E2E project read `locales = NULL`, `default_locale = 'en'`, `open_for_voters = true`.

**Against the last whole-suite run `268-08-perm-closed-project` (1121) and `restack/E2E-EXPECTED.json`:**
- Every one of the 141 existing projects has the same count and the same titles (compared as multisets): delta 0, titles pinned.
- `perm-locale-subset`: **+6**, the six titles listed above.
- Total 1127 = 1121 + 6. I updated `E2E-EXPECTED.json` with `"perm-locale-subset": 6` and `"total": 1127`, and its project counts sum to 1127. The coverage-tag census also counts 1127 tests in the default run.
- **N for plan 268-13: +6, in `perm-locale-subset` only.**

## Checks

- `yarn workspace @openvaa/dev-seed test:unit`: 85 files, 1396 tests passed. No dev-seed test lists template names one by one. The tests that iterate `BUILT_IN_TEMPLATES` (`assertKnownRowProps.builtins`, `nominationShapeCensus.builtins`, `fixedIdNamespace`, `smoke`) pick up the new template, and they pass, so there was no name to add.
- `yarn test:unit:tests e2eRunNoDeps`: 2/2. `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit`: exit 0. That is 27/27 turbo tasks (frontend 534 files passed, 3 skipped), `tests/` 26 files and 550 tests, `infra` 31 files and 1071 tests.
- `yarn build` 14/14. `yarn lint:check` exit 0; it includes `typecheck:tests`, the frontend typecheck, `assert:a11y-scan-wiring` and `assert:comment-hygiene`. `yarn format:check` exit 0. `yarn assert:e2e-coverage-tags`: 6 of 6 tags have a test, out of 1127. `bash -n tests/scripts/e2e-run.sh` passes.
- Acceptance greps:
  - `'perm-locale-subset'` in `templates/index.ts`: 1.
  - `perm-locale-subset` in `playwright.config.ts`: at least 1 (2).
  - `setProjectLocales(null, 'en')` in `global-setup.ts`: 1.
  - `--no-deps` in `e2e-run.sh`: 6 (usage example, usage line, parser, refusal message, refusal comment, invocation).
  - `--no-deps` in `tests/README.md`: at least 1. `memo window` in `tests/README.md`: 2.
  - `expect.soft|waitForTimeout` in the spec: 0.
- `--list --project perm-locale-subset --no-deps` lists 6 tests of `perm-locale-subset.spec.ts`. Before the spec existed, it answered `No tests found`, and no project-resolution error.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug in the plan's test design] The spec does not run in `serial` mode.**
- **Found during:** Task 2, while planning the red control.
- **Issue:** under `test.describe.configure({ mode: 'serial' })`, the first failing test skips the rest. The planted control could then never show "every test of the spec failed".
- **Fix:** I used `mode: 'default'` with independent tests. File order still holds under the project's `fullyParallel: false`. A failed test restarts the worker, whose `beforeAll` re-seeds idempotently.
- **Commit:** `d9b60ffab`

**2. [Rule 1 - Bug in the plan's literals] `/fi` rather than `/fi/`, and pool order in `data-locales`.**
- **Found during:** Task 2, in run `268-11-green-no-deps`, where `/fi/` answered 308.
- **Issue:** SvelteKit's trailing-slash 308 answers `/fi/` before the locale redirect, as `voter-locale-prefix` already shows by requesting `/fi`. Also, the offered list is published in pool order (Q7 ★).
- **Fix:** the spec requests `/fi` and `/fi/privacy?x=1`, and expects `en,fi` and `en,fi,sv`.
- **Commit:** `d9b60ffab`

**3. [Rule 1 - Bug] A dataset seeded earlier in the run offered a second election.**
- **Found during:** Task 3, in the whole-suite run `268-11-perm-locale-subset`. Test 3 failed: `voter-questions-heading` was not found. The page snapshot showed "Valitse vaalit" with two "[EL1] Election 1" checkboxes.
- **Root cause:** every teardown project waits for this project, the last node. So the identity-provider dataset (prefix `e2e-bankauth-idp-`, seeded at the tail of the perm chain) is still in the E2E project when the spec runs, and the voter question page asks which election to show. The `--no-deps` runs passed because the previous run's teardowns had already removed that dataset.
- **Fix:** `beforeAll` pre-clears `e2e-bankauth-` beside `test-` and `e2e-perm-`, as `base.setup.ts` already does. It then asserts that the project's elections are exactly the template's one, so a later namespace fails by name, not as a missing heading. The guard was seen red and green on planted rows (Red first above). Pre-clearing earlier is safe for the deferred teardowns, because `runTeardownAsserted` accepts a prefix that is already clear (`rowsBefore = 0`).
- **Files modified:** `tests/tests/specs/perm/perm-locale-subset.spec.ts`
- **Commit:** `256c0393a`. The whole-suite run was repeated as `268-11b-perm-locale-subset`, which was green.

**4. [Addition] `tests/README.md` § Project inventory.** I added a short paragraph for the new project after the closed-project paragraph. I also corrected that paragraph's "nothing runs ... after it" to "only `perm-locale-subset` runs after it".

**5. [Addition] `E2E-EXPECTED.json`** gained the new project's entry and total, as the operator's instructions ask (`.planning/` only, not code).

No package was installed. No CLAUDE.md rule needed an adjustment.

## Known Stubs

None.

## Threat Flags

None. T-268-36 is mitigated by the `afterAll` restore plus global setup's restore, and the project read `NULL`/`en` after the runs. T-268-37 is mitigated by `dependencies: ['perm-closed-project']`: the timings of `268-11-perm-locale-subset` show no test of another project running between the spec's first and last test. T-268-38 and T-268-SC are accepted, as planned.

## Self-Check: PASSED

- FOUND: tests/tests/specs/perm/perm-locale-subset.spec.ts
- FOUND: packages/dev-seed/src/templates/e2e/perm/perm-locale-subset.ts
- FOUND: tests/tests/utils/e2eRunNoDeps.test.ts
- FOUND: commit 114f10990
- FOUND: commit d9b60ffab
- FOUND: commit 256c0393a
- FOUND: tests/e2e-runs/268-11b-perm-locale-subset/results.json (exit 0)
- FOUND: tests/e2e-runs/268-11-red-control/results.json (6 unexpected)
