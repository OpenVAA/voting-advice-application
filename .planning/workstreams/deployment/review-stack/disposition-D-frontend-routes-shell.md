# Disposition — group D-frontend-routes-shell (slices 07 and 08)

Diff: `git diff origin/akita-ship-wip...HEAD`, swept at `515aaba92` + the backend group's commits; fixes on the source branch.

## Slice 07 — `apps/frontend/src/routes`

- Changed files: 187. Skipped as import-only (slice 01 list): 89. Reviewed: 98.
- Of the 98, 34 differ from the base only in a mechanical specifier rewrite the import-only list does not catch (`vi.mock('$lib/…')` → `vi.mock('#lib/….ts')`, import order, an extension added). Verified by a normalising filter (`$lib`→`#lib`, extensions stripped, removed/added lines paired per hunk), not read line by line. The other 64 were read in full diff.
- The substance is the SvelteKit 3 migration: `$app/env`, `error(status, message)` with the `{ status, message }` body, `goto(…, { reset })`, `data-sveltekit-reset`, the shallow-navigation guards, `SubmitFunction`/`AfterNavigate` from `$app/*`, and the env records.

| File : anchor | Item / rule | Disposition |
| --- | --- | --- |
| `routes/+layout.svelte` : comment above `let cancelPendingFocus` ("SvelteKit (2.70.3) reports `to.route.id` as `null`") | Comment Hygiene (comment describes the code as it is now); dependency moved to Kit 3.4.0, whose `initialize` builds the enter navigation from `result.state` | fixed `9678ca9d7` — the reason is stated without the old release |
| `routes/layout.tracking.svelte.test.ts` : file docblock "The enter navigation" bullet, `enter()` doc | same | fixed `9678ca9d7` — the case is described as the least-informative enter shape the layout must not depend on; no expectation touched |
| `routes/api/diagnostics/server.test.ts` : `afterEach` "reason: `Reflect.deleteProperty`, not `delete`" | Comment accuracy: `env` is now `#lib/server/privateEnv.ts`'s `Record<string, string \| undefined>`, so `delete` type-checks | fixed `c90f0f83f` — `delete env[SWITCH]`, reason removed; eslint, typecheck, the spec green |
| `routes/README.md` : "The app shell components that used to sit here now live" | Comment Hygiene (historical narrative), in a paragraph this diff rewrites | fixed `3599659f0` |
| `routes/(voters)/(located)/questions/+layout.svelte`, `results/…/+layout.svelte`, `…/[[id]]/+page.svelte` : `goto(…, { reset: … })` | Results Navigation Invariants; WCAG focus | not-a-finding: `reset: false` also keeps focus (Kit 3 `GotoOptions.reset`), but the root layout's `afterNavigate` moves focus itself with `focusNavigationTarget` on every non-shallow navigation; no `view-transition-name` added, no tracked URL read added to the `(located)` load (its diff is the `error()` signature only) |
| `routes/+layout.svelte` : `if (shallow && type === 'goto') return;` in the three navigation hooks | Errors / behaviour | not-a-finding: codemod guards that keep shallow `goto`s out of the analytics, version-reload and focus hooks; nothing in `src` makes a shallow navigation today |
| `routes/+layout.svelte` blank line after `let cancelPendingFocus`; `argument-condensation/+page.svelte`, `question-info/+page.svelte` blank line after the button | Formatting-only noise | not-a-finding: prettier-clean, left to avoid a format-only churn commit |
| `routes/**` error-body expectations `{ status, message }` (`layout.test.ts`, `layout.server.test.ts`, `auth/confirm/page.server.test.ts`, `error.svelte.test.ts`) | Lesson 10 (no expectation massaging) | not-a-finding: Kit 3's `error()` body carries `status`; the expectation follows the framework's contract, not a red gate |
| `routes/api/admin/jobs/adminJobsAuthorization.test.ts` : "The endpoints used to gate on …" | Comment Hygiene | not-a-finding for this sweep: the line is unchanged from the base (the file's change is a mock specifier); pre-existing on `akita-ship-wip` |
| `admin/email-sent/+page.svelte`, `contestant/email-sent/+page.svelte`, `contestant/register/code/email/+page.svelte`, `(voters)/(located)/questions/+page.svelte`, `…/questions/category/[categoryId]/+page.svelte` : `goto(…, { replaceState: true })`; also `invalidateAll` across routes and `#lib` | Deprecated framework API after a major upgrade | decision-needed: see below |

## Slice 08 — the rest of `apps/frontend`

- Changed files: 28 (27 by `apps/frontend` minus `src/lib`, `src/params/`, `src/routes`, plus `src/params.ts`, which the slice-06 pathspec `apps/frontend/src/params` does not match and so falls to this slice). Skipped as import-only: 2 (`src/app.d.ts`, `src/hooks.client.ts`). Reviewed: 26, all read in full diff, the new files (`kit.config.js`, `instanceAssets.js` and its test, `vite.instanceTheme.ts` and its test, `src/env.ts`, `src/params.ts`) in full.

| File : anchor | Item / rule | Disposition |
| --- | --- | --- |
| `.env.example` : "This file used to say … See `.planning/debug/resolved/…`" | Comment Hygiene (historical narrative; planning path), in the block this diff edits | fixed `9678ca9d7` — present-tense statement of what the setting prevents |
| `kit.config.test.ts` : `env.dir` docblock ("REGRESSION TEST", "invisible for the life of the repo", `.planning/` path), "the one that actually failed", "exactly as before" | Comment Hygiene | fixed `9678ca9d7` — no expectation touched; the spec green |
| `README.md` : "SvelteKit 2 frontend" | Docs updated with the change | fixed `3599659f0` |
| `src/env.ts` : `defineEnvVars` | `PUBLIC_PROJECT_ID` no-fallback; env completeness | not-a-finding: every `env.X` / `env['X']` read under `src` outside tests is declared (census by grep of the `env`/`privateEnv`/`publicEnv` records against the declared keys: 0 undeclared); `raw` passes values through and the adapter keeps its no-fallback throw |
| `src/hooks.server.ts` : `handleError` (`kind === 'app'` returns nothing) | Errors handled and logged | not-a-finding: an `error(...)` thrown by the app keeps its status and message (Kit 2 never routed those through `handleError`); framework 4xx answers `{ message: '<status>' }`, unknown errors log at 500 |
| `src/hooks.server.ts` : `paraglideHandle` no longer replaces `event.request` | Behaviour | not-a-finding: `reroute` in `hooks.ts` delocalises the path; Kit 3 forbids the replacement |
| `instanceAssets.js` | OWASP (path traversal / symlink) | not-a-finding: symlinks and special files refused before any write, atomic swap, tests cover both refusals and a concurrent pair |
| `vite.instanceTheme.ts` : values spliced into CSS | OWASP (injection) | not-a-finding: relies on `StaticSettingsSchema` (`FontNameSchema`, hex colours), which `resolveStaticSettings` enforces at the app-shared build |
| `paraglide.options.ts` : `JSON.parse(...).locales` as `Array<string>` | strict TypeScript | not-a-finding: build-time read of the tracked `project.inlang/settings.json`; a malformed file fails the build |
| `turbo.json` : instance inputs | Shared dependencies | not-a-finding: `instance/staticSettings.json` reaches the frontend through `@openvaa/app-shared`'s own build input; `static/` and `messages/` are listed here |
| `messages/README.md` : "validated against `en`" | Hard-coded locale | not-a-finding: the overrides are validated against `project.inlang`'s `baseLocale`, the base catalogue; no code literal |
| `vitest.config.ts` : `here` comment ("this file only ever saw one") | Comment Hygiene | not-a-finding for this sweep: the line is unchanged from the base |
| `eslint.config.mjs` : `see phase 157` / `158` / `157.1` / `157.2` | Comment Hygiene reference form | not-a-finding: the bare form the rule allows; the only changed line is the `#lib` boundary regex |

## Decisions needed

1. **Deprecated SvelteKit 3 APIs left by the migration.** Kit 3.4.0 marks `goto(…, { replaceState })` (use `replace`), `invalidateAll()` (use `refreshAll()`, which does not reset `page.state`) and `goto(…, { invalidateAll })` (use `refreshAll`) as deprecated. `replaceState: true` remains at five route call sites (one of them pinned by three call-shape expectations in `contestant/email-sent/page.svelte.test.ts`); `invalidateAll` is used in 11 non-test files across `routes` and `#lib` (`admin/login`, `contestant/login` and `contestant/(protected)/settings` pages; `navigationGuards.ts`, `rereadPageData.ts`, `ReadFailure.svelte`, `IdentityProviderGate.svelte`, `TermsOfUseGate.svelte`, `SetPasswordGate.svelte`, `PasswordResetScreen.svelte`, `PasswordSaveForm.svelte`). Options: (a) migrate all of them now in one `refactor` commit spanning slices 06 and 07, the tests' call-shape pins changing with the code; (b) leave them, since they still work in Kit 3, and record a follow-up todo for the next Kit major; (c) migrate only the pure rename `replaceState` → `replace` now and leave `invalidateAll` → `refreshAll` (a semantic difference in `page.state`) for a follow-up. Recommended: (b), because the app uses no `page.state`, the deprecations carry no removal date, and the change spans another group's slice.

## Checks run on what this group touched

eslint and prettier on the six touched files: 0 problems. `vitest run` of `kit.config.test.ts`, `api/diagnostics/server.test.ts`, `layout.tracking.svelte.test.ts`: 3 files, 25 tests passed. `yarn workspace @openvaa/frontend typecheck`: 3247 files, 0 errors, 0 warnings. `yarn assert:comment-hygiene`: 0 violations (it checks only its two mechanical rules; the reference and narrative rules were checked by reading and by a grep for `.planning/`, `D-NN`, phase/plan ids and narrative words over every reviewed file).

Blind spots: no browser or E2E run (barred by the brief), so the Kit 3 behaviour of `reset: false` (scroll and focus), the shallow-navigation guards and the enter navigation's `to.route.id` were checked by reading the installed Kit 3.4.0 types and client source, not observed. The 34 specifier-only route files were cleared by the normalising filter, not read. The 91 import-only files were not reviewed (slice 01's check). WCAG was judged from the diff only: no markup or copy changed in these slices, and no axe scan was run.
