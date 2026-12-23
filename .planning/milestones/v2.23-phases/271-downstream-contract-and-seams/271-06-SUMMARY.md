---
phase: 271-downstream-contract-and-seams
plan: 06
subsystem: settings, static-assets
tags: [downstream, settings-ext, app-settings, static-ext]
requires:
  - extensionContract.js SETTINGS_MEMBER and STATIC_PREFIX (271-02)
  - instanceAssets.js reading the overlay through instanceDir (271-01)
provides:
  - StoredSettingsSchema.ext (any JSON object; inner keys open; a non-object drops ext alone)
  - DynamicSettings.ext?: Record<string, JsonValue>, with the documented write route
  - JsonValue type exported from @openvaa/app-shared
  - appSettings.ext passed through by SupabaseDataProvider._getAppSettings (tested)
  - an instanceAssets case for files under static/ext/
affects: [271-07, 271-08, 271-09, 271-11]
tech-stack:
  added: []
  patterns:
    - "z.record(z.string(), z.json()) for a stored member whose inner keys are a downstream's own"
key-files:
  created: []
  modified:
    - packages/app-shared/src/data/schemas/storedSettings.schema.ts (+test)
    - packages/app-shared/src/settings/dynamicSettings.type.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts
    - apps/frontend/instanceAssets.test.ts
decisions:
  - "ext is z.record(z.string(), z.json()).optional(): arrays, null and scalars fail at the path ext, and partial preserve drops ext alone"
  - "JsonValue is a new exported type in dynamicSettings.type.ts; the package had no JSON value type"
  - "The write route is stated in DynamicSettings.ext's TSDoc. Under RLS, read settings and updated_at; replace only ext; update filtered on the updated_at read; zero rows means re-read and retry. The schema's TSDoc points to it"
  - "No provider code change: _getAppSettings already spreads the parsed stored value. The closed-project path (get_public_app_settings) answers its fixed values only, so ext is not answered there"
metrics:
  completed: 2026-12-18
  tasks: 2
---

# Phase 271 Plan 06: The downstream settings member and the static asset prefix Summary

A downstream can now keep per-project settings in `app_settings.settings.ext` and read them as `appSettings.ext`. The stored schema accepts any JSON object there and leaves its inner keys unchecked. A stored `ext` that is not an object drops only `ext` under the provider's partial-preserve parse, which logs it at `error` like any failing member. An unknown top-level key beside `ext` is still refused.

The published `DynamicSettings.ext?: Record<string, JsonValue>` says in its TSDoc three things:

- upstream never reads or writes it;
- it is as public as the rest of the row (voters read it), so it never holds a secret;
- how a downstream writes it: through the caller's own client under RLS (`project.edit_app_settings`, which project editors also hold), replacing only `ext` of the value read, guarded by the `updated_at` read.

No database change. Files a downstream adds under `instance/static/ext/` are served at `/ext/…` beside every base asset. `instanceAssets` already did this, so only a test was added.

**Pending operator review.** Every choice listed under `decisions` can be reversed.

## Tasks

| # | Task | Commit | Files |
|---|------|--------|-------|
| 1 | The `ext` settings member `[package]` | `679b03542` | `storedSettings.schema.ts` (+test), `dynamicSettings.type.ts`, `supabaseDataProvider.test.ts` |
| 2 | Static assets under `/ext/` | `4125b4522` | `instanceAssets.test.ts` |

## Red first

- **`storedSettings.schema.test.ts`:** 7 new cases were red before the member existed, then green, 85/85:
  - any JSON object parses unchanged (nested objects, arrays, strings, numbers, booleans, null);
  - `{}` is accepted and nothing is added when `ext` is absent;
  - a string, a number, an array or `null` fails at `ext` while partial preserve keeps the sibling (4 cases);
  - `unknownKey` beside `ext` is refused as the only unrecognised key.

  Every existing case is unchanged. The file's header lists `ext` among the cases.
- **`supabaseDataProvider.test.ts`:** 2 new cases were red against the built `@openvaa/app-shared` before the member, then green after `yarn build --filter=@openvaa/app-shared`, 190/190:
  - a stored `ext` reaches the answer unchanged, beside `matching`, and nothing is logged;
  - `ext: 5` is dropped, `matching` is kept, and one `ERROR` record has `issues: ['ext']`.
- **`instanceAssets.test.ts`:** the combined case passed at once, as the plan expected. It covers `static/ext/mark.svg` and `static/ext/icons/queue.svg` added beside every base file while `favicon.png` is replaced. **No code changed**, and the test was committed alone. An existing case already covered `ext/mark.svg` from an `OPENVAA_INSTANCE_DIR` overlay.

## v2.20 / v2.21 check (before the schema edit)

`git fetch origin feat/admin-content-editing feat/voter-production-readiness`:

| Branch | Tip | Top-level stored members | `ext`? |
|---|---|---|---|
| `origin/feat/admin-content-editing` (v2.21) | `51ba2a0b5` | survey entityDetails header headerStyle entities matching questions results elections access notifications contestantApp analytics | no (0 occurrences of `ext`) |
| `origin/feat/voter-production-readiness` (v2.20) | `483729eb3` | the same, plus video frontPage | no (0 occurrences) |
| this branch (after) | — | the v2.21 list, plus mail, admin, ext | — |

## Upstream readers of `.ext`

`grep -rnE "\.ext\b" apps/frontend/src packages/*/src --include=*.ts --include=*.svelte | grep -v test` finds two hits, and neither is a settings reader:

- `routes/admin/[[project=uuid]]/(protected)/ext/[extPage=extPage]/[...extRest]/+page.svelte:20`, `data.ext`: the dispatcher's own load answer (271-04), not the settings member.
- `storedSettings.schema.ts`: the member's TSDoc.

The provider passes `ext` through by spreading the parsed value, so it has no line of its own.

## Gates

- `DENO_CERT=/root/.ccr/ca-bundle.crt yarn test:unit`: 27/27 tasks, fully green, both before Task 1's commit and on the final tree.
- `yarn lint:check` (with `typecheck`, `typecheck:tests` and every assert) and `yarn format:check`: green before each commit.
- `yarn build --filter=@openvaa/app-shared`: green.
- E2E: none, by the operator's E2E policy of 2026-12-18. The member is new and optional, and no project stores it. Every project reads settings through the same unchanged spread. The phase close's scoped runs and Phase 274's full run cover it.

## Deviations from Plan

**1. `supabaseDataProvider.ts` unchanged** (it is in `files_modified`). The pass-through already exists through `{ ...stored }`, so only the test was added.

**2. [Rule 2] `JsonValue` added** to `dynamicSettings.type.ts` (exported through the package barrel), because the package had no JSON value type. If `vaa-saas` or a downstream already declares a type named `JsonValue` and imports `*` from `@openvaa/app-shared`, the two names could collide. Nothing in this repository does.

## Known Stubs

None.

## Hand-over to 271-07

- `listCallerProjects` has three callers to narrow to `{ locals }`:
  - `lib/server/project/namedProjectGrants.ts:38`, which passes `{ fetch: event.fetch, locals: event.locals }`;
  - the protected `+layout.server.ts:114` (`projectChoicesFor`);
  - the re-export in `lib/server/extension/index.ts`, `$extension-server`, which carries the signature into the downstream contract surface.

  `namedProjectHandle.ts` takes its own `listCallerProjects(event)` dependency, which wraps `listNamedProjectCallerProjects`. Changing the writer's signature changes the printed type 271-08's guard records, so 07 needs no contract edit yet, because the guard does not exist until 08.
- The WR-08 landing should keep downstream deep links: `/admin/ext/overview?x=1` → `/admin/<id>/ext/overview?x=1`. The dispatcher route's `extRest` makes any further segments part of the same page.
- Nothing in 05 or 06 touches the files 07 lists.
- Because of 05, `vite.config.ts` passes `frontendDir` and `defaultLocale` to `adminExtension`. Any scratch build 07 makes with an overlay needs that overlay's `nav.json` labels present in its default-locale messages.

## Hand-over to later plans

- **271-08 (contract):** state `ext` as above, the write route word for word from `DynamicSettings.ext`'s TSDoc, "never a secret", and `/ext/` for new assets. The guard's constants `SETTINGS_MEMBER = 'ext'` and `STATIC_PREFIX = 'ext'` match what the schema and the assets test use.
- **271-11 (docs):** `configuration/app-settings` gains `ext`. `instance/README.md` gains `static/ext/`.

## Self-Check: PASSED

- FOUND: the modified files above
- FOUND: commits `679b03542`, `4125b4522`
