# Phase 269: Validation Architecture

**Frameworks:** vitest (frontend, app-shared, root `scripts/tests`, `infra/vitest.config.ts`), `svelte-check` (type-level pins), Playwright via `tests/scripts/e2e-run.sh`.
**Quick command:** `yarn workspace @openvaa/frontend vitest run src/lib/api/adapters/supabase/pageSize.parity.test.ts` (seconds).
**Full unit command:** `yarn test:unit` (includes `test:unit:tests` and `test:unit:infra`).
**Guards:** `yarn assert:hosted-settings-parity`, `yarn lint:check` (runs it and `assert:comment-hygiene`).

## Requirement → check map

| Req | Criterion | Check | Type | Negative control | Plan |
|---|---|---|---|---|---|
| STATIC-03 | 2 | `pageSize.parity.test.ts`: constant = `config.toml [api] max_rows` = `hosted-settings.json api.max_rows` | unit | in-test mismatch fixture + temporary edit of the constant to `49999` seen red, reverted | 01 |
| STATIC-03 | 2 | `assert-hosted-settings-parity.mjs` three-way on the new file; gate test case "pageSize changed" | guard + unit | fixture case, plus `--page-size` pointed at a planted copy reading `1000` seen red | 01 |
| STATIC-03 | 2 | probe `api.max-rows` reads the new file | unit (infra) | `probe-hosted.test.ts` "JSON and pageSize disagree" case | 01 |
| STATIC-03 | 1 | `dataAdapter` absent from schema/defaults; overlay setting it throws a named error | unit | resolver case seen red before the removal | 02 |
| STATIC-06 | 1 | top-level keys of `StaticSettingsSchema` = `admin, appVersion, colors, font, supportedLocales` | unit | seen red while `dataAdapter` and `publisherLogo` are still in the schema | 02 |
| STATIC-06 | 1 | overlay setting `publisherLogo` throws a named error; `AppLogo` shows customization logo else OpenVAA logo | unit (component) | resolver case red first; AppLogo static-tier case removed, new "no customization → OpenVAA logo" case red against a planted static fallback | 02 |
| STATIC-02 | 1 | `appVersion` not in `StoredSettings`/`DynamicSettings` (type-level and runtime) | unit + svelte-check | planted `appVersion` member in a local type copy seen red | 02 |
| STATIC-06 | 4 | `createProject` refuses pool-external subset/default as `invalid-locales` before any request | unit | cases red before the check | 03 |
| STATIC-06 | 4 | writers and `effectiveProjectLocales` share one pool, derived from `staticSettings.supportedLocales` and checked with `isOfferedLocale` | unit | planted pool without the subset's default (`['en', 'sv']` for the shipped pool) seen red | 03 |
| STATIC-06 | 4 | overlay docs table: defaults vs deployment-wide | docs build + link check | — | 04 |
| all | 4 | full suite green, delta 0 vs `268-full` (1127) | E2E | — | 05 |

## Targeted E2E (each after the plan's last code commit; baseline `tests/e2e-runs/268-full`, delta 0, titles pinned)

| Plan | Projects (expected count) | Why |
|---|---|---|
| 01 | `voter-journey` (3), `cold-entry-dataroot` (5), `cold-entry-dataroot-contestant` (1), `admin-questions` (66) | the paged reads of the data provider (voter and contestant side) and the admin writer |
| 02 | `a11y-smoke` (26), `voter-dark-mode` (1), `admin-a11y-scan` (18), `contestant-entry-phone` (67) | `AppLogo` in every header; dark-mode logo choice; header logo geometry (`expectIllustrationClearOfLogo`) |
| 03 | `admin-a11y-scan` (18) | the admin-writer module every admin route imports (no route calls `createProject`) |
| 04 | none | docs only |
| 05 | full suite + `analytics-consent-free` | phase-round close |

## Sampling
- After every task commit: the task's own vitest files.
- After every plan: `yarn test:unit`, `yarn lint:check`, `yarn format:check`, typechecks, then the targeted runs.
- Before 269-05's full run: all of the above on the tip.
