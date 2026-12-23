---
phase: 268-per-project-locale-subsets
plan: 05
subsystem: frontend-i18n
tags: [i18n, routing, multi-tenant, switcher, guard]
requires: [268-01 localizeHref and currentLocaleRouting, 268-03 setProjectLocales in the browser and the request's i18n scope, 268-04 the custom-project strategy]
provides:
  - buildRoute builds every named-route href through #lib/i18n/routing.ts localizeHref, from the root (rootPath)
  - the password login's validated redirectTo is localized by the project's routing (no 307 hop)
  - initI18nContext().locales = [...getProjectLocales()], a plain array taken at init
  - LanguageSelection links each offered locale through the app's localizeHref
  - routingImports.test.ts, the guard against Paraglide's compile-time URL functions
affects: [268-11, 268-12, 268-13]
tech-stack:
  added: []
  patterns: [source-scanning import guard over src/**; relative `resolve` output made root-absolute before localization]
key-files:
  created:
    - apps/frontend/src/lib/routes/buildRoute.locale.test.ts
    - apps/frontend/src/lib/i18n/routingImports.test.ts
    - apps/frontend/src/lib/contexts/i18n/i18nContext.test.ts
    - apps/frontend/src/lib/dynamic-components/navigation/languages/LanguageSelection.svelte.test.ts
  modified:
    - apps/frontend/src/lib/routes/buildRoute.ts
    - apps/frontend/src/lib/routes/buildRoute.redirects.test.ts
    - apps/frontend/src/lib/routes/resultsRoutes.test.ts
    - apps/frontend/src/lib/server/auth/passwordLoginAction.ts
    - apps/frontend/src/lib/server/auth/passwordLoginAction.test.ts
    - apps/frontend/src/lib/contexts/i18n/i18nContext.ts
    - apps/frontend/src/lib/contexts/i18n/i18nContext.type.ts
    - apps/frontend/src/lib/dynamic-components/navigation/languages/LanguageSelection.svelte
    - apps/frontend/src/routes/(voters)/(located)/layout.tracking.test.ts
    - apps/frontend/src/routes/contestant/register/page.svelte.test.ts
decisions:
  - "buildRoute makes SvelteKit's `resolve` output root-absolute (drops leading `.`/`..` segments) before localizing, because on a server `resolve` answers a path relative to the current page and the app's localizeHref returns relative hrefs unchanged; the app is served at the root (as localePrefixRedirect.ts already assumes). Pending operator review: the alternative is `kit.paths.relative = false` or teaching routing.ts localizeHref to resolve dot-relative hrefs as Paraglide did"
  - "The guard also follows namespace imports of the runtime (`import * as rt` then `rt.localizeHref`), beyond the plan's named-import rule"
metrics:
  duration: ~3.5 h (two whole-suite runs, the first interrupted once red)
  completed: 2026-12-16
---

# Phase 268 Plan 05: Hrefs, switcher and i18n context on the project's routing Summary

Every href the app builds in a locale now follows the project's routing: `buildRoute` and the password login's `redirectTo` target go through the app's `localizeHref` (`#lib/i18n/routing.ts`), the language switcher lists the i18n context's locales, which are the project's offered list taken once at init, and a unit guard keeps Paraglide's compile-time URL functions out of `src/`.

## Operator round
All ★ (P2: the targeted run is `--project perm-closed-project`, the whole suite; P3/Q: context `locales` a plain array fixed at init). Operator decision of 2026-12-16 applied: E2E tests use only offered locales; expected counts from `restack/E2E-EXPECTED.json` (`perm-contestant-nominations` 160).

## Tasks
| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | Routes and the login target in the project's routing | `60b7c7710` | buildRoute.ts, buildRoute.locale.test.ts, passwordLoginAction.ts(+test), 4 test harness updates |
| 2 | The switcher and the i18n context offer the project's locales; guard | `ee2bbbbdd` | LanguageSelection.svelte(+test), i18nContext.ts(+test, type doc), routingImports.test.ts |
| fix | buildRoute answers a path from the root on a server | `dc5ec46f8` | buildRoute.ts, buildRoute.locale.test.ts |

As the plan asked, `routingImports.test.ts` was left out of Task 1's commit (it was red on `LanguageSelection.svelte` until Task 2) and added in Task 2's.

## Red first
- `buildRoute.locale.test.ts`: 4 of 6 red before the change (`expected '/' to be '/en/'`, `'/about'` vs `'/en/about'`, …); the two default-routing cases matching today's output were green, as intended.
- `passwordLoginAction.test.ts`: the 3 new cases red for both apps (6 failures: `'/fi/contestant/questions'` vs `'/contestant/questions'` under a Finnish default; `'/en/contestant/questions'` vs `'/contestant/questions'` under the English default).
- `routingImports.test.ts`: red naming `lib/routes/buildRoute.ts` and `lib/dynamic-components/navigation/languages/LanguageSelection.svelte` (both `imports localizeHref from the Paraglide runtime`); green after Task 2.
- `i18nContext.test.ts`: 2 of 3 red (`expected [ 'en', 'fi', 'sv' ] to deeply equal [ 'fi', 'en' ]`; the copy-not-pool case).
- `LanguageSelection.svelte.test.ts`: red (`expected '/results' to be '/en/results'`).
- Fix: the two relative-`resolve` cases red (`'../../contestant/login?…'` vs `'/sv/contestant/login?…'`, `'./'` vs `'/fi/'`).
- **Guard control:** `import { localizeHref as plantedLocalizeHref } from '#lib/paraglide/runtime.js';` added to `buildRoute.ts` turned the guard red with `"lib/routes/buildRoute.ts imports localizeHref from the Paraglide runtime"`; reverted with `git checkout -- apps/frontend/src/lib/routes/buildRoute.ts` (status clean).

## Checks
- `yarn test:unit` (DENO_CERT set) at `dc5ec46f8`: exit 0; frontend 14209 passed, 50 skipped (the integration files without their flags, as at baseline).
- `yarn workspace @openvaa/frontend build` 0, `yarn typecheck` 0, `yarn lint:check` 0 (one pre-existing warning in `IdentityProviderGate.svelte.test.ts`), `yarn format:check` 0.
- Acceptance greps: `#lib/paraglide/runtime.js` in buildRoute.ts 0; `` `/${locals.currentLocale}/${redirectTo}` `` in passwordLoginAction.ts 0; Paraglide URL functions imported from the runtime outside `src/lib/paraglide/` and tests 0; `getProjectLocales()` in i18nContext.ts 1.
- Served by hand on a temporary dev server after the fix: `/sv/contestant/settings` → 303 `/sv/contestant/login?redirectTo=contestant%2Fsettings`; `/fi/contestant/settings` → `/fi/contestant/login?…`; `/contestant/settings` → `/contestant/login?…`; `/fi/admin/questions` → `/fi/admin/login?errorMessage=loginFailed`.
- Template-built locale URLs in `tests/` re-grepped before the run (`lang-selector`, `/fi${buildRoute(…)}`, `localePath`): the specs use their own `tests/utils/buildRoute` and only pool locales; no spec asserts the switcher's hrefs.

## E2E
Pre-run each time: no `e2e-run.sh` or Playwright process; Supabase up (`openvaa-stack-up`), `.env` keys equal to `supabase status`.

- `tests/e2e-runs/268-05-perm-closed-project` at `ee2bbbbdd`: **red**, interrupted by the executor at 470/1121 with 1 failure (exit 130, restore ok); not evidence of anything else (deviation 1).
- **`tests/e2e-runs/268-05b-perm-closed-project` at `dc5ec46f8` (the whole suite, operator round P2 ★): green.** `exit` 0, `wrapper-exit` 0, no `VOID-host-suspend.txt`, restore ok. `results.json` stats: expected 1121, unexpected 0, skipped 0, flaky 0 (duration 78 min).
- Per-project counts equal to `restack/E2E-EXPECTED.json` for every project (delta 0); total 1121. The file's own `"total": 1125` key is stale (its project counts sum to 1121).
- Titles against `268-04c-perm-closed-project`: all 1121 equal; none only in either run. No title pins.
- `devserver.log`: 10 `level 50` records (the same count as in 268-03 and 268-04c), no strategy error.

## Deviations from Plan
1. **[Rule 1 - Bug] Server-built hrefs lost a non-default locale's prefix** (`dc5ec46f8`). The first run failed `candidate-mail` › `stores the language a candidate uses` (stored `en`, expected `sv`): the contestant sign-in at `/sv/contestant/login/email` redirected to `/contestant`. SvelteKit's `resolve` answers a path relative to the current page while a request is served (`paths.relative`; measured: `Location: ../../contestant/login?redirectTo=…` for `/sv/contestant/settings`). Paraglide's `localizeHref` resolved such an href against the origin and prefixed it; the app's `localizeHref` returns relative hrefs unchanged by design (268-01). `buildRoute` now drops the leading `.`/`..` segments (`rootPath`), which is what Paraglide effectively did, and answers a path rather than an absolute URL. Unit cases with a relative `resolve` mock seen red, then green; dev-server probe above. Pending operator review (reversible): alternatives are `kit.paths.relative = false` or moving the dot-segment handling into `routing.ts`.
2. **[Rule 3 - Blocking] Four unit harnesses mocked Paraglide's `localizeHref` or a partial runtime** and broke when `buildRoute` stopped calling it (Pitfall 10): `resultsRoutes.test.ts` (runtime mock now spreads the stub and sets `getLocale`; test retitled `carries the locale prefix of a locale other than the default`, was `… of a non-base locale`), `contestant/register/page.svelte.test.ts` (drives `getLocale` instead of `localizeHref`), `(located)/layout.tracking.test.ts` (its partial runtime mock lacked `sv`, which `init.ts` now loads; the mock was redundant with the stub and is removed; the tracking cases and their control unchanged), `buildRoute.redirects.test.ts` (docblock only: the prefix is the project's routing, no longer Paraglide's). No expectation pinned Paraglide's output for an already-prefixed input (Pitfall 11: none to update).
3. The guard follows namespace imports too (`import * as x` then `x.localizeHref`); `hooks.client.ts`'s namespace import reads only `defineCustomClientStrategy` and passes.
4. `i18nContext.type.ts` doc line updated (the project's offered locale codes, taken at init); not in the plan's file list.

## Threat Flags
None outside the plan's threat model. T-268-18: the validator runs first and `localizeHref` of a `/`-rooted path answers a path (unit cases; the refused values still fall back to the home). T-268-19: the switcher lists the context's `getProjectLocales()` copy (component test). T-268-20: guard seen red on a planted import. The `rootPath` step only ever shortens a `resolve` output to a `/`-rooted path; it cannot produce `//host` (a leading run of dot segments is replaced by one `/`, and route paths never start with `/`).

## Known Stubs
None.

## Pending for the operator
- Decision (deviation 1): `buildRoute` normalises `resolve`'s relative server output itself; reversible.
- `restack/E2E-EXPECTED.json` still has `"total": 1125`; its project counts sum to 1121.

## Self-Check: PASSED
- FOUND: buildRoute.locale.test.ts, routingImports.test.ts, i18nContext.test.ts, LanguageSelection.svelte.test.ts
- FOUND: commits `60b7c7710`, `ee2bbbbdd`, `dc5ec46f8` on `origin/feat/multi-tenant-foundations`
- FOUND: `tests/e2e-runs/268-05b-perm-closed-project` (exit 0, no VOID marker)
