---
phase: 268-per-project-locale-subsets
plan: 07
subsystem: admin-contestants, contestant-identity-provider, oidc
tags: [i18n, multi-tenant, admin, identity-provider, oidc, request-scope]
requires: [268-03 (the request's i18n scope carries the project's default and offered locales), 268-05 (the i18n context's `locales` is the project's offered list)]
provides:
  - the admin entity page's fields save reads `getProjectLocales()` per request (no module-level `LOCALES`); a stored name in a hidden locale survives a save
  - `EntityFieldsForm` posts one hidden input per offered locale, from the app context's `locales`
  - the identity-provider endpoint passes `supportedLocales: [...getProjectLocales()]` per request, so a name or short name with text in a locale the project does not offer is refused (400, nothing written)
  - the OIDC callback lands in the recorded flow locale only when `isProjectLocale`, otherwise in the request's own
affects: [268-12 (docs), 268-13 (full run)]
tech-stack:
  added: []
  patterns: [per-scope unit cases through runInI18nScope with setDefaultLocale/setProjectLocales; a stubbed handler echoing its deps as the response body to read per-request deps under concurrency]
key-files:
  created:
    - apps/frontend/src/routes/api/contestant/identity-provider/server.test.ts
  modified:
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/+page.server.ts
    - apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]/page.server.test.ts
    - apps/frontend/src/lib/admin/contestants/components/EntityFieldsForm.svelte
    - apps/frontend/src/lib/admin/contestants/components/EntityFieldsForm.svelte.test.ts
    - apps/frontend/src/routes/api/contestant/identity-provider/+server.ts
    - apps/frontend/src/lib/server/contestant/identityProviderRegistration.ts
    - apps/frontend/src/lib/server/contestant/identityProviderRegistration.test.ts
    - apps/frontend/src/routes/api/oidc/callback/+server.ts
    - apps/frontend/src/routes/api/oidc/callback/server.test.ts
decisions:
  - "EntityFieldsForm takes the offered locales from the app context (`const { t, locales } = getAppContext()`), not from a new prop: the component already reads `t` there, `locales` is a plain value fixed at context init (safe to destructure), and the visible multilingual `Input` reads the same list from the component context, so the hidden inputs and the visible fields cannot disagree."
  - "`localizedInputs` takes the locale list as a parameter and `fieldChanges` reads `getProjectLocales()` once per save, so both columns of one save use one list."
metrics:
  duration: ~3 h 30 min (of which ~2 h 20 min E2E, one run lost to a container restart)
  completed: 2026-12-17
---

# Phase 268 Plan 07: Entity form, identity-provider names and OIDC landing locale in the project's subset Summary

The last server-validated locale surfaces now follow the requesting project's offered locales. The admin entity form renders and reads only those locales and keeps a stored name in a hidden locale on save. The identity-provider registration refuses a name or short name with text outside the subset (400, nothing written). The OIDC callback lands in the recorded flow locale only when the project offers it, otherwise in the request's own.

## Operator round, hand-overs

- All items at ★. Q6 ★ applied here: a server-validated JSON input with a locale outside the project's subset is refused (the identity-provider body); form posts read only the subset's fields; stored hidden keys are kept by merge. P2 ★: targeted runs of `admin-contestants`, `admin-nomination-review`, `admin-a11y-scan`, `contestant-identity-provider`, `bank-auth`.
- 268-03's hand-over used as given: the request's i18n scope holds `{defaultLocale, locales}`; `getProjectLocales()` and `isProjectLocale()` read it. 268-05's hand-over: the i18n context's `locales` is `[...getProjectLocales()]` at init, which `getAppContext()` exposes as an own plain property.
- The paths matched the plan as Phase 265 left them.
- Standing decision (operator, 2026-12-16): compiled locales outside the pool redirect; E2E tests use only offered locales. I grepped the five projects' specs for locale literals and template-built locale loops. They use only `en`, `fi` and `sv`, all in the pool (`contestant-identity-provider` `FIT_LOCALES = ['fi','sv']`; `admin-contestants` builds `en` and `/fi`). The suite's project has `locales = NULL`, so it offers the whole pool, and nothing needed changing.

## Tasks

| Task | Name | Commit | Files |
| ---- | ---- | ------ | ----- |
| 1 | The admin entity form renders and reads the project's locales | `957592a57` | entity `+page.server.ts`, `page.server.test.ts`, `EntityFieldsForm.svelte`, `EntityFieldsForm.svelte.test.ts` |
| 2 | Identity-provider refusal outside the subset and the OIDC landing locale | `6147fce8b` | identity-provider `+server.ts`, new `server.test.ts`, `identityProviderRegistration.ts` (TSDoc only), its test, OIDC callback `+server.ts`, its `server.test.ts` |

## Red first

- **Task 1, entity page server:** 2 of 3 new cases failed against the module-level `LOCALES`:
  - `reads only the offered locales' fields and keeps a stored name outside them`: the posted `name.sv` overwrote the stored `'S'`.
  - `reads each request in its own scope`: two concurrent scopes, `fi`/`['fi','en']` and `sv`/`['sv']`.
  - The pool case (`reads every pool locale's field when the project offers the whole pool`) was green on both sides by design. It pins the current answer.
- **Task 1, form:** `posts one entry per locale the project offers and none for another pool locale` failed: it got `['name.en','name.fi','name.sv']` and expected `['name.fi','name.en']`.
- **Hide-not-delete control:** I planted `mergeLocalizedField` to drop every stored key outside `locales`. The stored-`sv` case went red (`reads only the offered locales' fields and keeps a stored name outside them`), and so did `reads each request in its own scope`. I reverted with `git checkout -- apps/frontend/src/lib/admin/contestants/localizedField.ts`: `git status` was clean and the file was 46/46 green again.
- **Task 2, registration module:** I added three cases with `supportedLocales: ['fi','en']`: a name `{fi, sv}` gets 400, a short name `{sv}` gets 400, and `{fi, en}` is saved. They pass without a logic change (the refusal already applies the list), as the plan says. To see them red I planted `isBoundedName` to ignore the list. That turned 4 cases red: the two new refusal cases and the two existing `xx` cases. I reverted it (file clean) and the cases went green again.
- **Task 2, endpoint (new `server.test.ts`):** both cases failed against the static pool:
  - `hands the registration the requesting project's offered locales and its default`: got `['en','fi','sv']`, expected `['fi','en']`.
  - `reads the locales of each request in its own scope`.
  - Seam: the registration handler is stubbed to echo `defaultLocale` and `supportedLocales` as its body, so each concurrent request reads back its own deps.
- **Task 2, OIDC callback:** `shows a failure in the request's own locale when the recorded one is a pool locale the project does not offer` failed: the recorded `sv` was accepted by Paraglide's `isLocale`. `shows a failure in the recorded locale when the project offers it` (`en`) is green on both sides by design.

## Checks

- `yarn vitest run "src/routes/admin" src/lib/admin/contestants`: 33 files, 499 tests green. `yarn vitest run src/lib/server/contestant src/routes/api/contestant src/routes/api/oidc`: 7 files, 280 tests green.
- At `6147fce8b`'s tree, all exit 0:
  - `yarn test:unit` (DENO_CERT set): frontend 532 files passed, 3 skipped (the integration files without their flags, as at baseline).
  - `yarn workspace @openvaa/frontend build`.
  - `yarn typecheck`.
  - `yarn lint:check`: warnings only, pre-existing.
  - `yarn format:check`.
- Acceptance greps, each as expected:
  - `staticSettings.supportedLocales` in `EntityFieldsForm.svelte`: 0.
  - `^const LOCALES` in the entity page server: 0.
  - `staticSettings.supportedLocales` in the identity-provider `+server.ts`: 0.
  - `isProjectLocale` in the OIDC callback `+server.ts`: 2.

## E2E

Before each run: no `e2e-run.sh` or Playwright process; Supabase up (`openvaa-stack-up`); migrations 00001–00042 local = applied; `.env` keys equal to `supabase status`. All at `6147fce8b`. I compared every run's per-project counts with `restack/E2E-EXPECTED.json` and its titles with `268-05b-perm-closed-project`.

| Run dir | exit / wrapper-exit | void | expected / unexpected / skipped / flaky | delta | titles = 268-05b |
| --- | --- | --- | --- | --- | --- |
| `tests/e2e-runs/268-07-admin-contestants` | 0 / 0 | no | 49 / 0 / 0 / 0 (`admin-contestants` 47) | 0 | yes |
| `tests/e2e-runs/268-07-admin-nomination-review` | 0 / 0 | no | 49 / 0 / 0 / 0 (`admin-nomination-review` 47) | 0 | yes |
| `tests/e2e-runs/268-07-admin-a11y-scan` | 0 / 0 | no | 20 / 0 / 0 / 0 (`admin-a11y-scan` 18) | 0 | yes |
| `tests/e2e-runs/268-07-contestant-identity-provider-b` | 0 / 0 | no | 984 / 0 / 0 / 0 (`contestant-identity-provider` 48, plus its dependency projects) | 0 for every project | yes |
| `tests/e2e-runs/268-07-bank-auth` | 0 / 0 | no | 16 / 0 / 0 / 0 (`bank-auth` 14) | 0 | yes |

`tests/e2e-runs/268-07-contestant-identity-provider` (the first attempt) is **not evidence**. It was killed at test 450/984 when the cloud container restarted: `exit` 143, no `results.json`, no void marker (the wrapper was killed, not the host suspended), and no test reported failed up to that point. I kept the directory and made the run again under `-b`, which is green.

## Deviations from Plan

1. **The stored-`sv` case was red before the change, not green.** The plan expected it to be green from the start and seen red only on the planted control. It posts `name.sv`, which the old pool-wide list read, so the stored `'S'` was overwritten. Under the subset the posted field is ignored and `'S'` is kept. It was also seen red on the control, as the plan asked. This is the same pattern 268-06 recorded.
2. **The registration-module cases were seen red on a planted control** (`isBoundedName` ignoring the list), because the plan allows no logic change there and the cases pass from the start.
3. **The concurrent-scope case on the entity page** (`reads each request in its own scope`) runs the two scopes with `Promise.all`, not one after the other. This is stronger than the plan's "two calls under two scopes".
4. **Comment updates beyond the plan's named TSDoc:**
  - The OIDC route's top docblock ("in the recorded locale when the project offers it").
  - The OIDC test file's header sentence.
  - The identity-provider route's docblock, which now mentions the offered locales.
  - `parseIntent`'s docblock ("a locale the project does not offer").
5. **The targeted `contestant-identity-provider` run was made twice.** The first was lost to the container restart (see E2E).

No auth gates. No package installed.

## Known Stubs

None.

## Threat Flags

None beyond the plan's threat model.
- T-268-24: the identity-provider refusal is checked against `getProjectLocales()` per request. The endpoint case and the module cases were seen red.
- T-268-25: `isProjectLocale(recorded)`, otherwise `locals.currentLocale`. The OIDC case was seen red.
- T-268-26: the hidden-key case was seen red on the planted key-dropping merge.

## Pending for the operator

- One reversible choice was taken while the operator was offline: `EntityFieldsForm` reads the offered locales from the app context rather than from a new `locales` prop (see decisions). The plan let the executor choose. The alternative is a prop the entity page passes from its data.
- Nothing else needs a decision.

## Self-Check: PASSED

- FOUND: commits `957592a57`, `6147fce8b` on `origin/feat/multi-tenant-foundations`
- FOUND: `apps/frontend/src/routes/api/contestant/identity-provider/server.test.ts`
- FOUND: the five green run dirs (exit 0, no VOID marker); `git status --short apps/frontend/src/lib/admin/contestants/localizedField.ts apps/frontend/src/lib/server/contestant/identityProviderRegistration.ts` clean
