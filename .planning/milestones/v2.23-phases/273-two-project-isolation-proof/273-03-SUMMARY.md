---
phase: 273-two-project-isolation-proof
plan: 03
subsystem: e2e-harness
tags: [host-mode, multi-tenant, e2e, scratch-spec, concurrency, planted-leaks, RES-05]
requires: ["273-02"]
provides:
  - "tests (1)-(5) of two-project-isolation.scratch.spec.ts: data and settings, translation overrides, the default locale and the locale subset under bursts of concurrent requests to both tenant hosts; the hydrated pages in two parallel browser contexts"
  - "plants/P1-root-load-cache.patch, plants/P2-locale-memo-unkeyed.patch, plants/P3-shared-i18n-scope.patch, each seen red in one run"
affects: [273-04, 273-05, 273-06, 274]
tech-stack:
  added: []
  patterns: ["a burst: one sequential warm-up GET per host, then rounds of Promise.all over Node fetch; every answer checked on its own; the failure names `<k> of <n> answers crossed`"]
key-files:
  created:
    - .planning/workstreams/multi-tenant/phases/273-two-project-isolation-proof/plants/P1-root-load-cache.patch
    - .planning/workstreams/multi-tenant/phases/273-two-project-isolation-proof/plants/P2-locale-memo-unkeyed.patch
    - .planning/workstreams/multi-tenant/phases/273-two-project-isolation-proof/plants/P3-shared-i18n-scope.patch
  modified:
    - tests/tests/specs/_scratch/two-project-isolation.scratch.spec.ts
decisions:
  - "Burst size stays at the planned 3 rounds x 8 per target (A2): P3 crossed 77 of 96 answers in its first run, so no raise was needed."
  - "The data tag (election name) and the contact token are in the SSR document of the voter home on the clean tree. Under P1, which skips the load's reads, both vanish, so they are carried by the root load's embedded fetch responses, not by rendered markup. Test (1) asserts them in the document, as planned."
  - "Test (2) carries the optional sequential control (Q4) as its first test.step. It was green under P3 and red under P1 (deterministic, 4 of 4)."
metrics:
  started: 2026-12-21T11:18:00Z
  completed: 2026-12-21T11:45:00Z
  duration: ~27 min
  tasks: 2
  commits: 1
---

# Phase 273 Plan 03: Two projects under concurrent requests, and plants P1-P3 Summary

Tests (1) to (5) send bursts of concurrent server-rendered requests to both tenant hosts of one host-mode dev server, and they open both hosts at once in two browser contexts. Each answer is checked on its own: the project id, the data tag, the contact, the `dynamic.appName` override in the title, `lang`, `data-default-locale`, `data-locales` and the prefix routing. The spec passed 6 of 6 on the clean tree. Three planted leaks each turned exactly their target tests red, and each failure text names the crossed count: an unkeyed root-load cache (P1), a locale memo keyed by a constant (P2) and one i18n scope shared by concurrent requests (P3).

## Commits

| Task | Commit | Message |
|---|---|---|
| 1 | `61c639c3c` | test(273-03): data, settings, overrides and locales of two projects under concurrent requests |
| 2 | none | No test changed after the runs. Every run matched its row the first time. |

## Task 1: the tests and the plants

**Helpers, local to the spec:**
- `getHtml(url)`: Node `fetch` with `redirect: 'manual'`. It answers `{ url, status, location, html }`.
- `burst(targets, rounds)`: one sequential warm-up GET per host, then `BURST_ROUNDS` (3) rounds. Each round is one `Promise.all` that asks every target `BURST_SIZE` (8) times. Every answer is kept.
- `oneAtATime(targets)`.
- `expectNoneCrossed(answers, reasonsOf, what)`: the failure message is `<what>: <k> of <n> answers crossed`, followed by the first five URLs with their reasons.
- `servedAs`: checks status, `data-project-id`, the own data tag and contact, and that the other project's tag and contact are absent. It never reads override tokens.
- `overridesOf`: checks the own `APPNAME-<P>-273 <locale>` in the `<title>` text and that the other project's `APPNAME-` token is absent anywhere.
- `langOf`, `titleOf`, `localeOfPath`.

No `request` fixture is used.

| # | Title part | Targets per round (x8) | Answers |
|---|---|---|---|
| 1 | `data and settings never cross` | A `/`, B `/` | 48 |
| 2 | `translation overrides never cross` | step 1: A `/`, A `/fi`, B `/`, B `/sv` one at a time; step 2: the same in bursts | 4 + 96 |
| 3 | `the default locale never crosses` | A `/`, B `/`: `lang` and `data-default-locale` A `en`, B `fi` | 48 |
| 4 | `the locale subset never crosses` | A `/`, B `/` (`data-locales` A `en,fi`, B `fi,sv`, own project id); A `/sv`, A `/en`, B `/en`, B `/fi` → 307 to `/`; A `/fi` → 200 `lang="fi"`, B `/sv` → 200 `lang="sv"` | 192 |
| 5 | `the hydrated pages never cross` | two fresh contexts, `Promise.all` of both `goto`s, 3 rounds: own title token, `lang`, switcher items = own subset in catalogue names, other's token not in the title; both contexts closed in `finally` | — |

**Plants.** Each was made by editing the file, running `git diff > plants/<name>.patch` and then `git checkout`. Each passes `git apply --check`, and the tree is clean afterwards.
- **P1** `routes/+layout.ts`: a module-level `let cached` holding `{ appCustomizationData, appSettingsData, electionData, constituencyData }`. The first request that builds an adapter fills it. Every later request skips the four reads and takes the cached values, and `setOverrides` is still applied from the cached customization.
- **P2** `lib/server/i18n/projectLocales.ts`: `entryOf(reader.projectId)` becomes `entryOf("")`.
- **P3** `lib/server/i18n/requestScope.ts`: one module-level `shared` scope. `Object.assign(shared, scope)` runs, then `storage.run(shared, callback)`.

**Gates:**
- `yarn typecheck:tests` 0, `yarn lint:check` 0 and `yarn format:check` 0.
- With both flags, `--list --project scratch-two-project-isolation` lists 6 `two-project isolation:` tests.
- The default `--list --grep-invert @probe` gives `Total: 1199 tests in 167 files`, with 0 `scratch-` entries.
- In the spec, `grep -c "\.planning\|273-0\|describe.serial"` = 0.

## Task 2: the runs

All runs used `FRONTEND_PORT=5173 PLAYWRIGHT_FRONTEND_HOST_MODE=1 PLAYWRIGHT_EDGE_HOST_MODE=1 tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<dir> --no-db-reset --no-watch --project scratch-two-project-isolation`. Each run was preceded by `support-throttle-clear.psql` and made one at a time. None was void, and each preflight reported 0 failures and 1 success with `E2E SERVED PROJECT OK …00e2 (host e2e.localhost)`.

**Clean run first.** `273-03-two-project` had no plant: `wrapper-exit` 0 and `exit` 0, with **6 passed** in 38.3 s. `env-posture.txt` records `frontend_mode=host`, `edge_mode=host`, `observed_expected=6`, `observed_unexpected=0` and `observed_skipped=0`. The verdict was `passed 6, failed 0, did not run 0`.

**Plant runs.** Each had `wrapper-exit` 1 and `exit` 1:

| # | Run dir | Plant | Red (crossed) | Green | Verdict |
|---|---|---|---|---|---|
| 2 | `273-03-p1-root-load-cache-red` | P1 | (1) **48 of 48** (`no TWOPROJ-<P>-273; no contact-<p>-273` on both hosts); (2) **4 of 4** in the sequential step (titles `Election Compass`, `Vaalikone`: the compiled message, no override) | (0), (3), (4), (5) | row's command exits 0; passed 4, failed 2, did not run 0 |
| 3 | `273-03-p2-locale-memo-red` | P2 | (2) **16 of 96** in the burst step (B `/sv` answered 307; sequential step green at that moment); (3) **24 of 48** (B `/`: `lang "en"`, `data-default-locale "en"`); (4) **70 of 192** (B `/`: `data-locales "en,fi"`; B `/fi` 200 not 307; B `/sv` 307 not 200); (5) A's title `APPNAME-A-273 fi`, `<html lang="fi" data-locales="fi,sv">` | (0), (1) | row's command exits 0; passed 2, failed 4, did not run 0 |
| 4 | `273-03-p3-shared-i18n-scope-red` | P3 | (2) **77 of 96** in the burst step (e.g. B `/` titled `APPNAME-A-273 fi`; A `/` titled `Election Compass`); the sequential step green | (0), (1), (3), (4), (5) | row's command exits 0; passed 5, failed 1, did not run 0 |

After each plant run, the plant was reverted right after the wrapper exited (`git apply -R`), and `git diff --quiet -- apps/frontend/src tests/scripts` passed. psql after every run found:
- `tenant_zone` NULL
- 0 `*.localhost` hosts in `project_domains`
- 0 `test_project_%` helpers
- 0 `…273a01`/`…273b01` projects
- 0 `e2e-273-%` users

The plan's Task 2 `<automated>` verify passes in full.

**Assumptions settled:**
- **A1 holds.** Vite dev SSR shares one module graph across requests: P1's module `let`, filled by global setup's request for the suite project, was served to both A and B.
- **A2 holds at the planned size.** 3 rounds × 8 per target crossed 77 of 96 answers under P3, with one attempt.

**Observations against the rows:**
- **P1, test (2).** The red came in the sequential step (4 of 4), before the burst step. P1 is deterministic, so this is the expected shape. The failure text contains `answers crossed` as the row requires.
- **P1, test (5).** It stayed green, as Revision 2 predicts: the browser's own load refetched each project's customization, and the title was repaired after hydration.
- **P2, the crossed value.** The shared entry carried A's locales (`en` / `en,fi`) to B, and in test (5) B's (`fi` / `fi,sv`) to A. The entry is refreshed every 10 s by whichever project's reader comes first, so which project wins changes during a run, and the counts of test (2) depend on timing.
- **P3, `lang` never crossed.** Tests (3), (4) and (5) stayed green, so the row's optional `lang` reds did not occur. `data-default-locale` and `data-locales` come from `event.locals`, and `lang` from the request's resolved locale.

**Project test-count deltas against the last full run (`270.1-full-4`):** 0. No canonical project changed. The opt-in `scratch-two-project-isolation` now lists 6 tests, up from 1, against its ceiling of 8 by 273-05.

**Projects whose path this plan changed:** `scratch-two-project-isolation` only, and its targeted green run is `273-03-two-project`. No product source change was committed.

## Deviations from Plan

**1. [Minor] P1 is three hunks in one file, not one hunk.** D-11 says "one hunk in one file". The module-level `let cached` has to sit above `load`, the customization read is in the middle of `load`, and the three reads are further down. The diff context does not merge them into one hunk. The plant is still one file and one leak. It applies cleanly and reverts cleanly.

**2. P2's patch writes `entryOf("")` with double quotes.** The plan's interface writes `entryOf('')`. The patch exists only for one run and is never formatted, so the behaviour is identical.

Nothing else differed: no auto-fixes and no test changes after the runs. Every run matched its row the first time.

## Handed back

- **273-02's open question is settled.** On the clean tree, the voter home's SSR document carries the election data tag (in the served locale) and the published contact. Under P1 both vanish, so they arrive through the root load's embedded fetch responses.
- **For 273-04 and 273-05.** The helpers `getHtml`, `burst`, `expectNoneCrossed` and `tenantOrigin` are in the spec and can be reused. The listing is now 6 tests, against a ceiling of 8.
- **No operator items** come from this plan. The CLAUDE.md sentence that 273-02 handed back still stands, unapplied.

## Known Stubs

None.

## Threat Flags

None. The spec only reads the local dev server and the local stack. The plants touched `apps/frontend/src` only while their own run was in flight.

## Self-Check: PASSED

- Commit `61c639c3c` is in `git log`.
- The spec and the three patch files exist. Each patch passes `git apply --check`.
- These run directories exist: `273-03-two-project`, `273-03-p1-root-load-cache-red`, `273-03-p2-locale-memo-red` and `273-03-p3-shared-i18n-scope-red`.
- `git diff --quiet -- apps/frontend/src tests/scripts` passes.
