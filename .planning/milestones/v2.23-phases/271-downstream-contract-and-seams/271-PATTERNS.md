# Phase 271: Pattern Map

Each new or changed file, its role, and the closest existing analog to copy. Paths under `src/`, `scripts/` (frontend) and `messages/` are `apps/frontend/…` unless written from the repository root.

| File (new / changed) | Role | Analog to copy | Notes |
|---|---|---|---|
| `apps/frontend/instanceDir.js` (new) + test | the one resolver of the overlay directory (`OPENVAA_INSTANCE_DIR`, else `<repo>/instance`) | `instanceAssets.js` (plain JS beside the Vite config, tested) | refuses a non-default dir holding `staticSettings.json` |
| `apps/frontend/instanceAssets.js`, `kit.config.js`, `paraglide.options.ts`, `scripts/i18n/instanceMessages.ts` | read the overlay through `instanceDir` | themselves | behaviour unchanged with the variable unset (existing tests stay green) |
| `apps/frontend/extensionContract.js` (new) | every reserved name, once | `src/lib/routes/route.ts`'s single-definition comment style | imported by the plugin, the message validator, the matcher, the guard |
| `apps/frontend/scripts/extension/adminExtension.ts` (new) + test | pure scanner and validator of `<overlay>/admin/` | `scripts/i18n/instanceMessages.ts` (`listInstanceMessageFiles`, symlink refusal, errors naming file and key) | node built-ins and relative imports only (loaded by Vite's config loader) |
| `apps/frontend/vite.adminExtension.ts` (new) + test | the Vite plugin: two virtual modules, the `@source` line | `vite.settingsTheme.ts` (transform of `app.css`), `vite.restartOnRootEnv.ts` (plugin + test) | `resolveId`/`load` for `virtual:openvaa/admin-extension-nav`, `virtual:openvaa/admin-extension` and `-server`; client-environment refusal of server-only overlay modules (Revision 1) |
| `apps/frontend/vite.config.ts`, `vitest.config.ts` | register the plugin; aliases and stubs for tests | their own plugin and alias lists | stubs in `src/lib/testing/__mocks__/` |
| `apps/frontend/turbo.json`, `packages/dev-seed/tests/turboBuildInputsGate.test.ts` | `instance/admin/**` input, `OPENVAA_INSTANCE_DIR` env | the `instance/messages/**` entry | gate test asserts both |
| `src/lib/extension/{index.ts,virtual.d.ts,types.ts}` (new) | `$extension`: `t`, types, admin kit re-exports | `lib/admin/components/*/index.ts` barrels | re-exports only |
| `src/lib/server/extension/index.ts` (new) | `$extension-server` | `lib/api/adminWriter.ts` exports | server-only by location |
| `src/routes/admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]/{+page.server.ts,+page.svelte,page.server.test.ts,page.svelte.test.ts}` (new) | the dispatcher | `pending-tasks/{+page.server.ts,page.server.test.ts}` (await admission, gated actions) | no layout of its own |
| `src/params.ts`, `src/lib/routes/matchers/extPage.ts` (new) + test, `lib/routes/{route,params}.ts` (+ tests) | matcher, `AdminAppExtension`, `extPage`/`extRest` | `matchers/uuid.ts`, `AdminAppSupport` lines | `routeConsistency.test.ts`, `route.test.ts` follow |
| `src/lib/analytics/pageviewRoutes.ts` | the dispatcher route, no parameter | the `AdminAppSupport` entry | `pageviewRoutes.test.ts` |
| `src/lib/dynamic-components/navigation/admin/AdminNav.svelte` (+ new `AdminNav.svelte.test.ts`) | downstream entries; the selection slot | its own `NavItem` list | Context Destructuring Rule; `assert:admin-literals` scope |
| `src/routes/admin/[[project=uuid]]/(protected)/+layout.server.ts` (+ `layout.server.test.ts`) | `params.project` tracked; `projectChoices` | `routes/+layout.server.ts:45` (`void params.project`) | read only when a selection is registered |
| `scripts/i18n/instanceMessages.ts` (+ test), `scripts/i18n/messageCatalog.ts` | `ext.` namespaces: validation, generated catalogue files | its own override path | the generated project already exists for overrides |
| `packages/app-shared/src/data/schemas/storedSettings.schema.ts` (+ test), `settings/dynamicSettings.type.ts` | `ext` member | the strictness test cases | `z.record(z.string(), z.json())` or the repo's JSON schema helper |
| `src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts` (+ test) | pass `ext` through | its `_getAppSettings` merge | one case: stored `ext` reaches `appSettings.ext` |
| `src/lib/server/project/{namedProjectHandle,hostProjectMemo,projectResolutionHandle}.ts`, `lib/server/analytics/projectAnalytics.ts`, `lib/server/http/{refuse,withSignal}.ts` (new), `lib/api/adminWriter.ts` (+ tests) | WR-08, IN-02..IN-05 | `265-REVIEW.md`'s proposed fixes | callers of `listCallerProjects` updated |
| `scripts/assert-downstream-contract.mjs` (new, repo root), `scripts/tests/extensionContractGate.test.ts` (new), root `package.json` | the guard and its negative controls | `scripts/assert-hosted-settings-parity.mjs` + `scripts/tests/hostedSettingsParityGate.test.ts` | never named `downstream*.ts` under `scripts/tests/` |
| `apps/docs/src/routes/(content)/developers-guide/configuration/downstream-contract/+page.md` (new), `apps/docs/src/lib/navigation.config.ts` | the contract document with the marked block | `configuration/static-settings/+page.md` | navigation regenerated with `scripts/generate-navigation-config.ts` |
| `instance/README.md` | layout gains `admin/`, `messages` gains `ext.`, `static/ext/`, `OPENVAA_INSTANCE_DIR`, a pointer to the contract | itself | the only upstream file under `instance/` |
| `tests/downstream-fixture/instance/{admin/nav.json,admin/ProjectSelection.svelte,admin/lib/{ProjectsTable.svelte,queue.server.ts},admin/pages/overview/{Page.svelte,page.server.ts},messages/{da,en,et,fi,fr,lb,sv}.json,static/ext/fixture-mark.svg}`, `tests/downstream-fixture/{README.md,tsconfig.json}` (new) | the fixture | a downstream's `instance/` (`deploy-nuortenvaalikone`'s, read-only) | imports only `$extension`/`$extension-server` |
| `tests/scripts/e2e-run.sh`, `tests/playwright.config.ts`, `tests/tests/specs/downstream/downstream-fixture.spec.ts` (new), `tests/README.md` | opt-in project | `PLAYWRIGHT_EDGE_HOST_MODE` (wrapper, config guard, inventory row) | `env-posture.txt` `instance=` |
| docs: `developers-guide/frontend/routing`, `localization/*` (the `ext.` rule), `configuration/app-settings` (`ext`), `admin-app`; `.claude/skills/components/` | describe the tree | 270.1-13's docs plan | CLAUDE.md text handed back |
| `271-12` orchestrator | gates, fixture build, three closing runs, records | `270.1-14-PLAN.md` | baseline `270.1-full-4` 1199, delta 0 |


Revision 1: the plan numbers above follow `271-CONTEXT.md` § Revision 1 amendments (old 271-01 split into 271-01..03; later plans moved up by two).
