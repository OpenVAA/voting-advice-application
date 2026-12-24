---
phase: 269-staticsettings-pruned
plan: 02
subsystem: app-shared static settings, frontend AppLogo, stored-settings parity
tags: [static-settings, logo, appVersion, overlay-resolver]
requires: [269-01]
provides:
  - StaticSettings with exactly admin, appVersion, colors, font, supportedLocales (staticSettings.keys.test.ts)
  - resolveStaticSettings REMOVED_KEYS map, a named build error for an overlay setting dataAdapter or publisherLogo
  - AppLogo with two tiers (the project's app-customization publisherLogo, else the bundled OpenVAA logo)
  - appVersion pinned out of StoredSettings, DynamicSettings and the strict stored schema
affects: [269-04]
tech-stack:
  added: []
  patterns:
    - "a removed overlay key refused before the merge by a key -> replacement-sentence map, not only by the strict schema"
key-files:
  created:
    - packages/app-shared/src/settings/staticSettings.keys.test.ts
  modified:
    - packages/app-shared/src/settings/staticSettings.ts
    - packages/app-shared/src/settings/staticSettings.schema.ts
    - packages/app-shared/src/settings/staticSettings.schema.test.ts
    - packages/app-shared/src/settings/resolveStaticSettings.ts
    - packages/app-shared/src/settings/resolveStaticSettings.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/storedSettings.parity.test.ts
    - apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte
    - apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte.test.ts
decisions:
  - "The appVersion run-time pin asserts rejection (`StoredSettingsSchema.safeParse({ appVersion: { version: 2 } }).success === false`), because the stored schema is a `z.strictObject` at every level."
  - "The schema test keeps top-level-member unknown-key coverage through new `admin` and `appVersion` cases in place of the removed `dataAdapter` and `publisherLogo` ones."
  - "The publisherLogo refusal says the logo is the project's app-customization publisherLogo, 'stored per project'; it does not name an Admin App page, because no admin UI writes publisherLogo on this branch."
metrics:
  duration: ~75 min (about 35 of them the four E2E runs)
  completed: 2026-12-17
---

# Phase 269 Plan 02: StaticSettings holds five keys Summary

`StaticSettings` now holds exactly `admin`, `appVersion`, `colors`, `font` and `supportedLocales`, pinned by `staticSettings.keys.test.ts` against both the schema and the shipped object. `dataAdapter` and `publisherLogo` have left the schema and the defaults. An instance overlay that still sets either fails the build with `instance/staticSettings.json sets <key>, which is no longer a static setting: <replacement>`. For `dataAdapter` the replacement is `SUPABASE_PAGE_SIZE` in `pageSize.ts`, held equal to `max_rows`; for `publisherLogo` it is the project's app-customization `publisherLogo`. `AppLogo` shows the project's logo or the bundled OpenVAA logo. `appVersion` is pinned at the type level and at run time as a member of neither `StoredSettings` nor `DynamicSettings`.

Operator round: as recorded in `269-01-SUMMARY.md`, every item is at its ★ (Q2 remove the logo now, Q3 a named build error).

## Tasks

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | The `appVersion` pins; AppLogo has two tiers | `562eeb999` | storedSettings.parity.test.ts, AppLogo.svelte, AppLogo.svelte.test.ts |
| 2 | `dataAdapter` and `publisherLogo` leave StaticSettings; the five-key pin | `a5f05d889` | staticSettings.ts, staticSettings.schema.ts (+ test), staticSettings.keys.test.ts, resolveStaticSettings.ts (+ test) |
| 3 | Targeted E2E runs | none | none |

## Red first and negative controls

- **`appVersion` pins:** green on the tree, since they pin a property that already holds. Type control: a temporary `type Probe = StoredSettings & { appVersion?: unknown }` with the same assertion made `yarn workspace @openvaa/frontend typecheck` report `ERROR "src/lib/api/adapters/supabase/storedSettings.parity.test.ts" 49:81 "Type 'false' does not satisfy the constraint '"Expected: literal boolean: false, Actual: literal boolean: true"'."` (1 error). The file was restored from a copy, and the typecheck then gave 0 errors.
- **AppLogo:** in the rewritten test, `@openvaa/app-shared` is mocked with `staticSettings.publisherLogo = { url: '/static.png', urlDark: '/static-dark.png' }`. Before the component change, 3 of 11 cases failed with `expected <img class="h-full" …> to be null`, because the old component showed the static file. Those were the new case `shows the OpenVAA logo even when the app-shared settings object carries an extra publisherLogo`, `shows the OpenVAA logo with its own title when there is no project logo` and `shows the OpenVAA logo when the project logo has no url`. After the change, 11/11 pass. Every static-tier case was removed. The kept and added cases cover a logo with a dark version (light, dark, and inverse in light mode), a logo with no dark version (dark mode and inverse, with no `invert` class), the OpenVAA logo with its `<title>` `common.openVAA`, and the alt from the publisher name, from the prop and empty.
- **Five-key pin and resolver:** before the schema change, 4 of 13 failed. Both key cases showed 7 schema keys and 6 shipped keys against 5. The `dataAdapter` case got the old `…sets dataAdapter, which is not instance-overlayable…` message without `SUPABASE_PAGE_SIZE`. The `publisherLogo` case got `expected [Function] to throw an error`, because the old schema accepted it. After the change, app-shared passes 636/636.

## Gates

On `562eeb999` and again on `a5f05d889`, these were all green: `yarn workspace @openvaa/frontend typecheck` (0 errors, 0 warnings), `yarn typecheck`, `yarn lint:check`, `yarn format:check` and `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit` (27/27 tasks). `yarn build` was also green on `a5f05d889`. On that commit, the frontend compiles against the pruned type. After those gates, only one comment line of `resolveStaticSettings.ts` was reworded. Prettier and the app-shared settings tests (137/137) were run again on it before the commit.

Acceptance greps:
- `git grep -n staticSettings -- apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte` prints nothing.
- `git grep -n "dataAdapter\|publisherLogo" -- packages/app-shared/src/settings/staticSettings.ts packages/app-shared/src/settings/staticSettings.schema.ts` prints nothing.
- Under `packages/app-shared/src`, the two keys appear only in the resolver's `REMOVED_KEYS` map, its TSDoc and the resolver test cases. The other hits are the per-project `storedCustomization.schema.ts` `publisherLogo` and its test, which are a different key on the stored customization.

## Targeted E2E

Every run used `tests/scripts/e2e-run.sh --run-dir tests/e2e-runs/<dir> --no-db-reset --no-watch --project <p>`, with dependencies, one after another, at `a5f05d889` (each run's `head`).

| Run dir | Exit | Void | expected / unexpected / skipped / flaky | Project count (`E2E-EXPECTED.json`) | Delta | Titles = `268-full` |
|---|---|---|---|---|---|---|
| `tests/e2e-runs/269-02-a11y-smoke` | 0 | no | 28 / 0 / 0 / 0 | a11y-smoke 26 (26) | 0 | yes |
| `tests/e2e-runs/269-02-voter-dark-mode` | 0 | no | 3 / 0 / 0 / 0 | voter-dark-mode 1 (1) | 0 | yes |
| `tests/e2e-runs/269-02-admin-a11y-scan` | 0 | no | 20 / 0 / 0 / 0 | admin-a11y-scan 18 (18) | 0 | yes |
| `tests/e2e-runs/269-02-contestant-entry-phone` | 0 | no | 118 / 0 / 0 / 0 | contestant-entry-phone 67 (67) | 0 | yes |

The dependency projects' counts and titles also equal `268-full`: data-setup-base 1, data-teardown-base 1, auth-setup 2, contestant-entry-scan 45, data-setup-passwordless-session 1, data-teardown-passwordless-session 1. No spec was added or changed, so the delta is 0.

## Deviations from Plan

None in code. Wording choices:
- The schema test's removed unknown-key cases were replaced by `admin` and `appVersion` cases, so that top-level-member strictness stays covered by more than `colors.light` and `font`.
- The `publisherLogo` refusal does not say "set in the Admin App" (see decisions).

## Requirements

- **STATIC-03:** complete. `dataAdapter` has left `StaticSettings`, and 269-01's three checks hold `SUPABASE_PAGE_SIZE` equal to `max_rows`. Marked complete in REQUIREMENTS.md.
- **STATIC-02:** the test half is done. The "documented as deployment-wide" half (D-09, D-10) lands with 269-04's docs, so it stays Pending until then.
- **STATIC-06:** the logo bullet and criterion 1's five keys are done. The `createProject` pool check (269-03) and the overlay docs (269-04) remain, so it stays Pending.

## Known Stubs

None.

## Threat Flags

None. T-269-03 is mitigated: a removed key gets a named build error, and the strict schema covers every other key. T-269-04 is unchanged.

## Self-Check: PASSED

- FOUND: packages/app-shared/src/settings/staticSettings.keys.test.ts
- FOUND: 562eeb999, a5f05d889
- FOUND: tests/e2e-runs/269-02-{a11y-smoke,voter-dark-mode,admin-a11y-scan,contestant-entry-phone} (exit 0, no VOID marker)
