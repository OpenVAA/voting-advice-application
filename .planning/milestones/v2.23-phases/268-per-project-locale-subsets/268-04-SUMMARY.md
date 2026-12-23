---
phase: 268-per-project-locale-subsets
plan: 04
subsystem: frontend-i18n
tags: [i18n, paraglide, routing, multi-tenant, hooks]
requires: [268-01 routing functions, 268-03 locals.defaultLocale/locals.locales and the request's i18n scope]
provides:
  - Paraglide compiled with strategy ['custom-project', 'baseLocale']
  - PROJECT_STRATEGY, projectLocaleOfUrl, readHtmlLocaleRouting, seedBrowserLocaleRouting, HTML_DEFAULT_LOCALE_ATTRIBUTE, HTML_LOCALES_ATTRIBUTE (#lib/i18n/strategy.ts)
  - registerServerProjectStrategy (#lib/server/i18n/serverStrategy.ts)
  - localePrefixRedirectHandle (successor of basePrefixRedirectHandle), right after projectLocalesHandle
  - <html data-default-locale data-locales>, written by the exported renderHtmlRoot
  - the browser's client strategy over window.location, registered in hooks.client.ts
affects: [268-05, 268-11, 268-12, 268-13]
tech-stack:
  added: []
  patterns: [Paraglide custom strategy per runtime over one pure localeOfPath; routing published on the HTML root before the first getLocale()]
key-files:
  created:
    - apps/frontend/src/lib/i18n/strategy.ts
    - apps/frontend/src/lib/i18n/strategy.test.ts
    - apps/frontend/src/lib/server/i18n/serverStrategy.ts
    - apps/frontend/src/lib/server/i18n/serverStrategy.test.ts
    - apps/frontend/src/lib/server/i18n/localePrefixRedirect.ts (git mv of basePrefixRedirect.ts)
    - apps/frontend/src/lib/server/i18n/localePrefixRedirect.test.ts (git mv of basePrefixRedirect.test.ts)
  modified:
    - apps/frontend/paraglide.options.ts
    - apps/frontend/src/hooks.server.ts
    - apps/frontend/src/hooks.server.test.ts
    - apps/frontend/src/hooks.client.ts
    - apps/frontend/src/app.html
    - tests/tests/specs/contestant/contestant-entry-phone.spec.ts
    - tests/tests/specs/perm/perm-contestant-nominations/locales.spec.ts
    - tests/playwright.config.ts
decisions:
  - "renderHtmlRoot is exported from hooks.server.ts (the file already exports the non-hook supabaseHandle), not moved to htmlRoot.ts; its test extends hooks.server.test.ts"
  - "A compiled locale outside the pool (da, et, fr, lb in this build) is outside every project's offered locales, so its prefix 307s to the unprefixed URL (P5 ★); the two E2E specs that drove such prefixes were narrowed to offered locales as an interim, reversible change under the coordinator's option 1, operator decision pending"
metrics:
  duration: ~4.5 h (three whole-suite runs of ~40-70 min each)
  completed: 2026-12-16
---

# Phase 268 Plan 04: Run-time project locale strategy Summary

Paraglide now asks the app which locale a request or a tab is in: the `custom-project` strategy answers from the request's project routing on the server (the i18n scope 268-03 installs) and from the `<html data-default-locale data-locales>` attributes in the browser, both through 268-01's `localeOfPath`. A GET or HEAD for the project default's own prefix, or for a compiled locale the project does not offer, answers 307 to the same path without it, after the project's locales are known. The build's base locale no longer decides routing.

## Operator round, hand-overs
- Operator round: all ★ (Q1 C, Q4 cookie dropped, P2 whole-suite run, P5 307 for the default's prefix and prefixes outside the subset). No located change applied.
- 268-01 and 268-03 hand-overs used as given: `localePrefixRedirectTarget`, `currentLocaleRouting`, `setProjectLocales`; `locals.defaultLocale`, `locals.locales`, the request's i18n scope; the runtime stub already had `defineCustom*Strategy`.
- A4 held: the Vite plugin accepted `custom-project`; the generated `runtime.js` has `strategy = ["custom-project", "baseLocale"]`. `src/lib/paraglide/` is gitignored, so nothing generated is committed.

## Tasks
| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Run-time project locale strategy | `7c32a292e` | paraglide.options.ts, strategy.ts(+test), serverStrategy.ts(+test) |
| 2 | Prefix redirect per project, hooks, HTML root | `e3ab2f3f1` | localePrefixRedirect.ts(+test), hooks.server.ts(+test), hooks.client.ts, app.html |
| fix | Multi-word label check without a French route (interim) | `95308303c` | contestant-entry-phone.spec.ts, playwright.config.ts |
| fix | Nomination fit tests over the offered locales (interim) | `8a38eecfa` | perm-contestant-nominations/locales.spec.ts |

Handle sequence (`grep -A10 "sequence(" apps/frontend/src/hooks.server.ts`):

```
export const handle: Handle = sequence(
  inFlightHandle,
  projectResolutionHandle,
  supabaseHandle,
  logoutDeadlineHandle((event) => event.locals.supabase.auth.signOut({ scope: 'local' })),
  namedProjectHandle,
  projectLocalesHandle,
  localePrefixRedirectHandle,
  paraglideHandle,
  appGateHandle
);
```

## Red first
- Task 1: both test files failed before the modules existed (`Failed to resolve import "./strategy"`, `"./serverStrategy"`); 25 cases green after. Planted control: the server strategy without its `scope.locales` guard turned "answers undefined in a scope without locales" red; reverted.
- Task 2: `localePrefixRedirect.test.ts` failed (`localePrefixRedirectHandle is not a function`, 14 cases) and `hooks.server.test.ts` failed to import before the change. Planted controls, each reverted: the handle ignoring `locals` (English routing hard-coded) turned 6 cases red; `renderHtmlRoot` without the `isLocale` filter turned "writes no value that is not a compiled locale" red.
- Interim test rework: with the 179.1 row fix reverted (`inputAndIconContainerClass` `flex flex-1` → `flex grow`), `tests/e2e-runs/268-04-control-multiword-label-red` (`--project contestant-entry-phone`): 117 passed, 1 failed, the retitled test (label `"Mot de passe"` 40.5 px tall against the 30.375 px limit); the fix restored, never committed.

## Checks
- `vitest run src/hooks.server.test.ts src/hooks.client.test.ts src/lib/server/i18n src/lib/i18n`: 3869 passed.
- `yarn workspace @openvaa/frontend build`: exit 0. `yarn typecheck`: exit 0 (also after the test changes). `yarn lint:check`: exit 0. `yarn format:check`: exit 0.
- `yarn test:unit` (DENO_CERT set): exit 0; frontend 527 files / 14179 tests passed, 3 files / 50 tests skipped (the integration files without their flags, as at baseline).
- Acceptance greps: `strategy: ['custom-project', 'baseLocale']` 1; `'url'|'cookie'` in paraglide.options.ts 0; `custom-project` in runtime.js 1; `document.|window.` in strategy.ts code 0; `basePrefixRedirect` in apps/frontend/src 0; `data-locales` in the `renderHtmlRoot` TSDoc ≥ 1; `defineCustomClientStrategy` in hooks.client.ts 1 (the runtime is imported as a namespace); `page.url|$app/state` in hooks.client.ts 0; `data-default-locale="%defaultLocale%"` in app.html 1.
- Served by hand on the E2E dev server: `/` → `<html lang="en" data-default-locale="en" data-locales="en,fi,sv">`; `/en/results?x=1` → 307 `/results?x=1`; `/fi` → `lang="fi"`.
- Template-built locale URLs in `tests/tests` re-grepped (`` `/${locale…}` ``, `localePath`, loops over locale lists, literal `'da'|'et'|'fr'|'lb'`): the remaining callers (`voter-locale-prefix`, `contestantLoginPage`, `mailedLink`, the nominations fixtures, `FIT_LOCALES`/`REVIEW_LOCALES` = fi, sv) use pool locales only; `adminQuestionsData.LOCALES` and `candidate-mail`'s stored `da` are data, not URLs; `preflight.ts` reads catalogue files.

## E2E
Pre-run each time: no `e2e-run.sh` or Playwright process; Supabase up, `.env` keys filled.

- `tests/e2e-runs/268-04-perm-closed-project` at `e3ab2f3f1`: **red**, 597 passed, 1 failed, 527 did not run, not void (deviation 1).
- `tests/e2e-runs/268-04-control-multiword-label-red` (`--project contestant-entry-phone`, the 179.1 row fix reverted locally): 117 passed, 1 failed, the retitled test; the removal control.
- `tests/e2e-runs/268-04b-perm-closed-project` at `95308303c`: **red**, 966 passed, 4 failed, 155 did not run, not void (deviation 2).
- **`tests/e2e-runs/268-04c-perm-closed-project` at `8a38eecfa` (the whole suite, operator round P2 ★): green.** `exit` 0, wrapper exit 0, no `VOID-host-suspend.txt`, restore ok. `results.json` stats: expected 1121, unexpected 0, skipped 0, flaky 0 (duration 81 min).
- Per-project counts against `restack/E2E-EXPECTED.json`: every project equal except **`perm-contestant-nominations` 160 (expected 164, delta −4)**, the four removed `locales:` titles; total 1121 = 1125 − 4.
- Titles against `268-03-perm-closed-project`: 1120 equal; only in 268-03, the French label title and `locales: … fit 320 px in da|et|fr|lb`; only here, `phone 390: a multi-word password label stays on one line beside the reveal toggle`.
- `devserver.log` of the green run: no Paraglide or strategy error (`grep -ci "custom-project|strategy|paraglide.*(error|warn)"` 0); its only `level 50` records are 10 `Client error`, the same count as in the 268-03 run.

## Deviations from Plan
1. **[Rule 1 - Bug, test premise] `contestant-entry-phone`: the French label check reworked** (`95308303c`). The first whole-suite run, `tests/e2e-runs/268-04-perm-closed-project` (597 passed, 1 failed, 527 did not run, not void), failed `phone 390: in French, the password label stays on one line beside the reveal toggle`: `fr` is compiled but not in the pool (en, fi, sv), so `/fr/…` now 307s to English (P5 ★). Under the coordinator's option 1, operator decision pending, reversible: the test opens both pages unprefixed and replaces the password label with `Mot de passe` in the page only (`page.evaluate`), then runs the same assertions. **Title pin:** `phone 390: in French, the password label stays on one line beside the reveal toggle` → `phone 390: a multi-word password label stays on one line beside the reveal toggle` (count unchanged).
2. **[Rule 1 - Bug, test premise] `perm-contestant-nominations` `locales:` loop narrowed** (`8a38eecfa`). The second run, `tests/e2e-runs/268-04b-perm-closed-project` (966 passed, 4 failed, 155 did not run, not void), failed the `da`, `et`, `fr`, `lb` cases for the same reason. Under the coordinator's option 1, operator decision pending, reversible: the loop is `staticSettings.supportedLocales` without the default (fi, sv in this build). **Removed titles (−4, `perm-contestant-nominations` 164 → 160):** `locales: the editor and the nominations view fit 320 px in da|et|fr|lb`.
3. The plan's must-have "every existing spec passes unchanged" did not hold: the P5 ★ redirect of compiled locales outside the pool contradicts the two specs above; both changes are recorded for the operator.
4. `localePrefixRedirect.test.ts` covers the handle only (plus the two old handle cases); the target-function cases live in `routing.test.ts` since 268-01.

## Threat Flags
None outside the plan's threat model. T-268-13 by the slash collapse (unit case `/fi//evil.example`); T-268-14 by `isLocale` on both attributes (unit case with a quote-bearing value, control seen red); T-268-15 by dropping `cookie`; T-268-16 by the server strategy reading only the request's scope (outside a scope it answers `undefined`); T-268-17 by whole-segment matching and an unprefixed target.

## Known Stubs
None. `buildRoute` still builds hrefs through Paraglide's `localizeHref`, which is correct while the project's default equals the base locale; plan 268-05 replaces it.

## Self-Check: PASSED
- FOUND: strategy.ts, strategy.test.ts, serverStrategy.ts, serverStrategy.test.ts, localePrefixRedirect.ts, localePrefixRedirect.test.ts (the `basePrefixRedirect*` files exist no more: intentional `git mv`)
- FOUND: commits `7c32a292e`, `e3ab2f3f1`, `95308303c`, `8a38eecfa` on `origin/feat/multi-tenant-foundations`
- FOUND: `tests/e2e-runs/268-04c-perm-closed-project` (exit 0, no VOID marker)
