---
phase: 269-staticsettings-pruned
plan: 04
subsystem: docs (instance overlay, developer guide, READMEs, CLAUDE.md)
tags: [docs, staticSettings, supportedLocales, page-size, logo, multi-tenant]
requires: [269-01, 269-02, 269-03]
provides:
  - the overlay docs' five-key classification (admin.email default; appVersion, colors, font, supportedLocales deployment-wide)
  - the removed-key sentences (dataAdapter, publisherLogo fail the build, naming the replacement)
  - SUPABASE_PAGE_SIZE documented with its unit test, parity guard and probe
  - the two-tier logo (project's app-customization logo, else the OpenVAA logo) in every page that names the logo
  - createProject and setProjectLocales documented as refusing a locale outside supportedLocales before the request
affects: [269-05]
tech-stack:
  added: []
  patterns:
    - "a removed key is spelled only in a sentence that says it fails the build"
key-files:
  created: []
  modified:
    - instance/README.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/static-settings/+page.md
    - apps/docs/src/routes/(content)/developers-guide/configuration/app-customization/+page.md
    - apps/docs/src/routes/(content)/developers-guide/deployment/hosted-settings/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/data-api-and-adapters/+page.md
    - apps/docs/src/routes/(content)/developers-guide/frontend/components/generated/dynamic-components/appLogo/AppLogo/+page.md
    - packages/app-shared/src/settings/README.md
    - apps/frontend/src/lib/api/README.md
    - CLAUDE.md
decisions:
  - "colors and font are classified 'deployment-wide (compiled)' as the plan's action table and D-10 say, with one sentence that per-project colours and fonts are not available in this release; the must_haves line's 'will override' wording was not used, because the docs describe only what the tree does."
  - "The generated AppLogo page was produced by the docs pipeline (yarn workspace @openvaa/docs generate:docs), because yarn docs:components alone writes only to the gitignored apps/docs/scripts/.temp; every other regenerated path was restored."
  - "The overlay layout example drops instance/static/images/logo.svg: with no static logo key nothing in staticSettings.json points at it."
metrics:
  duration: ~30 min (about 5 of them the full unit run)
  completed: 2026-12-17
---

# Phase 269 Plan 04: the pruned static settings in the docs Summary

The overlay docs now list the five static keys and say which one is a default a project replaces (`admin.email`) and which apply to every project the deployment serves: `appVersion`, `colors` and `font` (the deployment's compiled theme and font) and `supportedLocales` (the pool every project's locales are drawn from). `instance/README.md` holds this as one table. The static-settings page puts a scope word on each key. In both documents, `dataAdapter` and `publisherLogo` appear only in the sentences that say an overlay setting them fails the build, and those sentences name the replacement. The page size is documented as `SUPABASE_PAGE_SIZE` in `pageSize.ts`, kept equal to `max_rows` by the frontend unit test, the hosted-settings parity guard and the `api.max-rows` probe. The logo is documented as the project's app-customization logo, else the OpenVAA logo; the regenerated AppLogo page says the same. `createProject` and `setProjectLocales` are documented as refusing a locale outside `supportedLocales` before the request. `CLAUDE.md`'s data-flow bullet names the constant, and its Settings Architecture bullet names the five keys.

## Commits

| Task | Commit | Message |
|---|---|---|
| 1 | `900e74aae` | docs(269-04): the five static settings, which are defaults and which are deployment-wide |
| 2 | `f2c20de07` | docs(269-04): the page-size constant, the two-tier logo and the pool refusal |

## Checks

- Task 1 verify: `git grep -n "publisherLogo\|dataAdapter"` over `instance/README.md` and the static-settings page, filtered with `grep -v fail`, prints nothing. `git grep -c "deployment-wide" -- instance/README.md` gives 4.
- Task 2 verify: `yarn test:unit:infra` passed, 31 files and 1073 tests. That run includes `hosted-settings-reference.test.ts`, which reads the hosted-settings page. `git grep -n "dataAdapter\|staticSettings.publisherLogo" -- CLAUDE.md apps/docs apps/frontend/src/lib/api/README.md`, excluding the static-settings page, prints nothing. `git grep -c SUPABASE_PAGE_SIZE -- CLAUDE.md` gives 1.
- Acceptance: `git grep -n dataAdapter -- CLAUDE.md apps/docs instance` prints only the two removed-key sentences, `instance/README.md:110` and the static-settings page's overlay paragraph.
- Docs: `yarn workspace @openvaa/docs build` passed after each task. The docs pipeline's link validation (`validate-links.ts`, run by `generate:docs`) checked 224 markdown files, 621 internal links and 359 anchors and found nothing.
- `yarn format:check` passed. `yarn lint:check` exited 0 with warnings only, none of them errors; those warnings were already in the tree, and this plan changed no code. The same run passed the hosted-settings parity, comment-hygiene and project-scoped guards and the docs/frontend typecheck (0 errors).
- `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit` exited 0. The frontend passed 14288 tests with 51 skipped, `tests/` passed 555 and `infra` passed 1073.
- **No E2E run: docs only.** No served file changed. The E2E delta is 0 against `268-full` (1127) and no title changed.

## Out-of-scope generated drift (restored)

The docs pipeline regenerated these paths. They were restored with `git checkout --`, and no untracked file was left behind:

- `apps/docs/src/routes/(content)/developers-guide/frontend/routing/generated/+page.md` (the generated route map)

No other generated page changed.

## Deviations from Plan

- **Generator command.** The plan names `yarn docs:components`. That command writes only to the gitignored `apps/docs/scripts/.temp/components/` and left the AppLogo page unchanged. The page reached its route through `yarn workspace @openvaa/docs generate:docs`, which runs component docs, the route map, the move, the navigation config, link validation and `prettier` on the docs workspace. Only the AppLogo page's diff was kept.
- **`instance/README.md`, beyond the listed edits:** the layout example and the `static/` paragraph drop the example logo file, because nothing points at it any more. The "What cannot be overlaid" `dataAdapter` bullet became a "page size" bullet, because the wording rule allows the key only in a "fail" sentence. The table sits under `### staticSettings.json` as a `####` section.
- **Static-settings page:** besides removing the two bullets, it gained a short paragraph saying where the page size and the logo live.
- **`apps/frontend/src/lib/api/README.md`:** besides the `createProject` row, the outcome table's `invalid-locales` row also names the refusal made before the call.
- **Hosted-settings page:** the `must agree` note names the unit test, the parity guard and the probe as well as the constant. No table cell that the reference test reads was touched.

## Requirements

- **STATIC-02** is complete: the pin landed in 269-02, and `appVersion` is now documented as deployment-wide.
- **STATIC-06** is complete: the five keys and the logo landed in 269-02, the writers' pool check in 269-03, and the overlay docs (criterion 4) in this plan.
- **STATIC-03** was already complete.
- STATIC-04 and STATIC-05 remain held.

## Known Stubs

None.

## Self-Check: PASSED

- FOUND: every file in key-files.modified (each modified in `900e74aae` or `f2c20de07`)
- FOUND: `900e74aae`, `f2c20de07` in `git log`
