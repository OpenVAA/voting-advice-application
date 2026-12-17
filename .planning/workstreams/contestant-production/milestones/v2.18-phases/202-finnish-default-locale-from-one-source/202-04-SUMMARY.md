---
phase: 202-finnish-default-locale-from-one-source
plan: 04
subsystem: frontend-i18n
tags: [i18n, hooks, memo, root-load]
requires: ["202-01", "202-02", "202-03"]
provides:
  - "projectDefaultLocale memo + projectDefaultLocaleHandle ($lib/server/i18n/projectDefaultLocale)"
  - "locals.defaultLocale; root server load returns defaultLocale; browser applies it"
  - "getFallbackDefaultLocale() in $lib/i18n"
affects: [202-05, 202-06]
tech-stack:
  added: []
  patterns: ["stale-while-revalidate process memo as the sole server writer of a module default"]
key-files:
  created:
    - apps/frontend/src/lib/server/i18n/projectDefaultLocale.ts
    - apps/frontend/src/lib/server/i18n/projectDefaultLocale.test.ts
    - apps/frontend/src/lib/server/i18n/projectDefaultLocale.follow.test.ts
  modified:
    - apps/frontend/src/hooks.server.ts
    - apps/frontend/src/app.d.ts
    - apps/frontend/src/routes/+layout.server.ts
    - apps/frontend/src/routes/+layout.ts
    - apps/frontend/src/routes/layout.server.test.ts
    - apps/frontend/src/routes/layout.load.test.ts
    - apps/frontend/src/lib/i18n/init.ts
    - apps/frontend/src/lib/i18n/README.md
    - apps/docs/src/routes/(content)/developers-guide/localization/supported-locales/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/environmental-variables/+page.md
    - instance/README.md
decisions:
  - "D-202-03: per-process memo, 60 s SWR, first read bounded at 2 s"
  - "D-202-07: URL base stays a build setting; disagreement logged, never thrown"
  - "D-202-09: anon client, provider built inside the read closure"
  - "D-202-17: memo is the server's only writer; the universal load applies in the browser only"
  - "D-202-18: NULL is 'no project row': warn, not cached, retried"
metrics:
  completed: 2026-12-01
  tasks: 3
---

# Phase 202 Plan 04: projects.default_locale applied as the runtime default Summary

A per-process memo reads `projects.default_locale` through `SupabaseDataProvider.getProjectDefaultLocale()` (anon client), applies it to `$lib/i18n` on every request from a handle before `paraglideHandle`, publishes it through the root server load, and the browser applies it in the root universal load; a disagreement with the build's base locale, a not-offered value and a missing project are each logged once. A follow test over the real modules shows the i18n default, adapters and name rule follow a column change.

**Status: complete** (deferred E2E made on the merged wave B tree: `tests/e2e-runs/waveB-final-full` (872/872, exit 0, no void marker)).

## API

- `createProjectDefaultLocaleSource({ read, now?, maxAgeMs = 60_000, firstReadTimeoutMs = 2_000, baseLocale, projectId? }) → { resolve(): Promise<string> }` (never rejects; re-applies its value with `setDefaultLocale` on every call).
- `createProjectDefaultLocaleHandle(source): Handle` (sets `event.locals.defaultLocale`).
- Instances `projectDefaultLocale`, `projectDefaultLocaleHandle`; `init` (production only) awaits `projectDefaultLocale.resolve()`.
- `getFallbackDefaultLocale()` added to `$lib/i18n`.

## Log wordings

- Disagreement (`log.error`, once per pair): `projects.default_locale is "<value>" but this build's base locale is "<base>": set the default of supportedLocales in instance/staticSettings.json to "<value>" and rebuild, or change projects.default_locale`
- NULL (`log.warn`, once per streak, not cached): `project_default_locale answered no value for project <id>; using <locale> until it does`
- Not offered (`log.error`, once per value): `projects.default_locale is "<value>", which this deployment does not offer; using "<fallback>" instead`
- Read failure (`log.warn`, once per streak): `Reading the project default locale failed; keeping the last known value`

## Commits

| Task | Commit |
|---|---|
| 1 (red window opens) | `98cd08913` test(202-04): add failing tests for the project default-locale memo and its followers |
| 2 (red window closes; last code commit) | `2119cd953` feat(202-04): apply projects.default_locale as the runtime default on the server and in the browser |
| 3 docs | `b65cae94f` docs(202-04): the project's default locale is the one runtime source and must match the build's default |

## Fast verification

- Red: 2 suites missing the module, 2 root-load expectations failing (evidence).
- Green: memo + follow + redirect tests 31 passed; frontend suite 355 files / 9857 tests; `lint:check` exit 0.
- D-202-14 check passed on this branch (only 202-04 commits after `ab2fad050`).

## Deviations from Plan

- **[Rule 2/quality] `getFallbackDefaultLocale()`** added to `$lib/i18n` so the memo's log lines can name the static fallback without temporarily swapping the module default.
- A NULL answer after a good value keeps that last good value (the plan's tests cover NULL before any value, where the fallback is kept).
- **[Rule 1 - lint]** `func-style` fix for the test clock, folded into the Task 2 commit.

## Deferred E2E

`--project perm-closed-project` covering run (`tests/e2e-runs/202-04-covering`), also 202-03's; dev-server log: 0 `but this build's base locale is`, ≥ 1 NULL warning. Deltas: 202-03/202-04 +0; 202-02 `voter-locale-prefix` +3 (evidence/202-04-e2e.md).

## Threat Flags

None beyond the plan's register (T-202-07..10 mitigated as planned; `defaultLocale` in the hydration payload is a public locale code).

## Self-Check: PASSED
