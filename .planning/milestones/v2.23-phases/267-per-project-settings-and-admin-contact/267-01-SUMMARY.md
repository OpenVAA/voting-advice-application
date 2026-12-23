---
phase: 267-per-project-settings-and-admin-contact
plan: 01
subsystem: settings
tags: [app-shared, zod, settings, analytics, mail, admin-contact, type-parity]
requires: []
provides:
  - "CONSENT_MODES, ConsentMode, VISIT_ID_MODES, VisitIdMode in @openvaa/app-shared (settings/analyticsSettings.ts); the frontend's analytics/modes.ts re-exports them"
  - "FEATURE_KEYWORDS (['llm']), FeatureKeyword, FEATURE_KEYWORD_PATTERN (/^[a-z][a-z0-9_-]{0,31}$/), FeatureListSchema (settings/features.ts)"
  - "MAIL_SENDER_NAME_MAX_LENGTH (64), isMailSenderName, MailSenderNameSchema (settings/mailSettings.ts)"
  - "StoredSettingsSchema: analytics { trackEvents?, enabled?, consentMode?, visitIdMode? }, mail { senderName? }, admin { email? } (z.email()), each strict; admin.copyTo refused"
  - "DynamicSettings: analytics.enabled (required), consentMode?, visitIdMode?; mail { senderName? }; admin?: { email: string }"
  - "shipped dynamicSettings: analytics { trackEvents: false, enabled: true }, mail {}, no admin key"
  - "apps/frontend/src/lib/api/adapters/supabase/storedSettings.parity.test.ts, checked by svelte-check"
affects: [267-02, 267-03, 267-04, 267-05, 267-06, 267-07, 267-08]
tech-stack:
  added: []
  patterns:
    - "Type-level parity of an app-shared schema and type lives in the frontend, where svelte-check type-checks .test.ts files; vitest erases types and passes on drift"
key-files:
  created:
    - packages/app-shared/src/settings/analyticsSettings.ts
    - packages/app-shared/src/settings/features.ts
    - packages/app-shared/src/settings/features.test.ts
    - packages/app-shared/src/settings/mailSettings.ts
    - packages/app-shared/src/settings/mailSettings.test.ts
    - apps/frontend/src/lib/api/adapters/supabase/storedSettings.parity.test.ts
  modified:
    - packages/app-shared/src/index.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.ts
    - packages/app-shared/src/data/schemas/storedSettings.schema.test.ts
    - packages/app-shared/src/settings/dynamicSettings.type.ts
    - packages/app-shared/src/settings/dynamicSettings.ts
    - packages/app-shared/src/settings/README.md
    - apps/frontend/src/lib/analytics/modes.ts
    - apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts
key-decisions:
  - "The stored admin.email is validated with zod 4's z.email(); the SQL reader of plan 267-03 uses its own regex (plan check N2), so the two rules should be compared there"
  - "isMailSenderName counts code points ([...value].length), refuses \\p{Cc}, <, >, \", backslash and a blank value"
  - "The closed-project answer of SupabaseDataProvider now carries analytics.enabled: true from the shipped defaults; its five exact unit expectations were updated (outside files_modified)"
requirements-completed: []
duration: 2h20m
completed: 2026-12-14
---

# Phase 267 Plan 01: The per-project settings contract Summary

The stored settings schema and `DynamicSettings` gain `analytics.enabled`, `analytics.consentMode`, `analytics.visitIdMode`, `mail.senderName` and the public contact `admin.email` (no `copyTo`); the feature-keyword, display-name and analytics-mode vocabularies live once in `@openvaa/app-shared`; a svelte-checked `expectTypeOf` test holds schema and type equal, proven by two planted drifts.

## Operator round

All items are at the ★ except Q2, which carries the operator's own answer (opt-ins recorded, never published; no `copyTo`; `admin?: { email: string }`). The plans are written at that answer: no stop, no located change. Q4 (contact at `app_settings.settings.admin.email`), A1 (key names) and P3 (type shape) at the ★, applied as written.

## Baseline

- Plan start: `cc9d0d10246a5fc91062ca0d34a181680ffc2fe4`.
- `yarn install`, `yarn build` green (full turbo cache). Docker and Supabase were up; applied migrations end at `00031`.
- The baseline `yarn test:unit` / `yarn lint:check` ran in the background while Task 1's files were being written, so it was not a clean baseline: it showed `labelWrap.test.ts` (known), a load failure of `servedEntityType.test.ts` while `@openvaa/app-shared` was being rebuilt by this plan's own `yarn build --filter` (re-run alone: 9/9 green), and an import-order lint error in this plan's in-progress `storedSettings.schema.ts` (fixed before its commit). The final run on the plan's last commit is the comparison that counts: `labelWrap.test.ts` is the only red.

## Key check (v2.20 and v2.21 refs)

`git fetch origin`; `origin/feat/voter-production-readiness` (`c523f05ef`) and `origin/feat/admin-content-editing` (`672aba8fb`): each `storedSettings.schema.ts` has an `analytics` member with `trackEvents` only and no `mail`, `admin` or features member. `git grep` for `consentMode|visitIdMode|senderName|copyTo|FEATURE_KEYWORDS|analytics.enabled` over `packages/app-shared/src`, `.planning/` and the schema finds only phase 182's deployment-level analytics projection (`{ active, consentMode, visitIdMode }` from the environment), which already exists on this branch and is not a stored key. Neither ref adds `analytics.enabled`, a stored `consentMode`/`visitIdMode`, a `mail` or `admin` member or a feature list.

## Red first

- **Task 1:** `features.test.ts` and `mailSettings.test.ts` failed with `Cannot find module './features'` / `'./mailSettings'` (2 files failed, no tests). Green after: 2 files, 35 tests.
- **Task 2:** 15 of the new schema cases failed before the schema change (every `analytics` read-back with a new member, every `mail` and `admin` case, the two LEVEL 2 unknown-key cases and the shipped-defaults case: the top-level strict object refused `mail`/`admin` at the root, so the paths were `[]`, not `['mail']`). The four `analytics` refusal cases (`consentMode: 'open'`, `visitIdMode: 'cookie'`, `enabled: 'no'`, `provider`) already passed before the change, because the strict `analytics` object refused those unknown members; they are kept as pins that the widened object still refuses them and that partial preserve drops `analytics` alone. Green after: app-shared 24 files, 426 tests.

## Parity controls (Task 3)

- **(a) schema side**, temporary `extra: z.boolean().optional()` in `analytics`, rebuilt: `yarn workspace @openvaa/frontend typecheck` red, `1 ERRORS`:
  `ERROR "src/lib/api/adapters/supabase/storedSettings.parity.test.ts" 12:76 "Type 'Partial<{ trackEvents: boolean; enabled: boolean; ... }>' does not satisfy the constraint '{ extra: \"Expected: never, Actual: boolean\"; ... }'. Property 'extra' is missing ..."`.
  The same drift under `yarn workspace @openvaa/frontend vitest run storedSettings.parity`: **1 file, 4 tests passed**, which is why the test is judged by the type checker.
- **(b) type side**, temporary `senderAddress?: string` in `DynamicSettings['mail']`, rebuilt: typecheck red, `1 ERRORS`:
  `ERROR "src/lib/api/adapters/supabase/storedSettings.parity.test.ts" 16:71 "Type 'Partial<{ senderName?: string | undefined; senderAddress?: string | undefined; }>' does not satisfy the constraint '{ senderName?: ...; senderAddress?: \"Expected: string, Actual: never\" | ... }'"`.
- Both reverted with `git checkout -- <file>`, rebuilt, typecheck `0 ERRORS`; `git status --short` clean.

## Gates on the last code commit (`4e239eb8a`)

| Gate | Result |
|---|---|
| `yarn test:unit` | red only on `apps/frontend/src/lib/components/labelWrap.test.ts` (known); frontend 440 files passed, 1 failed; every other workspace green |
| `yarn lint:check` | exit 0 (comment hygiene 0 violations) |
| `yarn format:check` | exit 0 |
| `yarn typecheck` | exit 0 |
| `yarn workspace @openvaa/frontend typecheck` | 3927 files, 0 errors, 0 warnings (the six spread-into-`AppSettings` test files included) |

## Targeted E2E (against `266-full`)

| Run dir | Exit | Project passed / failed / did not run | 266-full | Delta | Title pin |
|---|---|---|---|---|---|
| `tests/e2e-runs/267-01-voter-journey` | 0 | 3 / 0 / 0 (plus `data-setup-base`, `data-teardown-base` 1/1 each) | 3 | 0 | `voter journey › full voter journey end-to-end` passed |
| `tests/e2e-runs/267-01-voter-prefs-tracking` | 143 (interrupted) | not evidence | 26 | – | – |
| `tests/e2e-runs/267-01-voter-prefs-tracking-2` | 0 | 26 / 0 / 0 (whole run, the perm chain it depends on included: 854 / 0 / 0 over 115 projects) | 26 | 0 | `voter-prefs-tracking (EFLOW-08) › the relay is active` passed |

`voter-prefs-tracking` is the tail of the perm serial chain, so a `--project voter-prefs-tracking` run pulls the whole chain (854 tests here). The first run was killed by the executor's own tool time limit at test 743/854 (exit 143, no `results.json`, the wrapper's restore interrupted after `yarn db:stop`); no test had failed in it, but an interrupted run is not evidence. The stack was brought back with `openvaa-stack-up` and the run repeated under `-2`. No `VOID-host-suspend.txt` in any run directory.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Closed-project unit expectations of the data provider**
- **Found during:** final `yarn test:unit` after Task 3
- **Issue:** `SupabaseDataProvider._getAppSettings` answers a closed project's `analytics` as `{ ...dynamicSettings.analytics, ...declared.analytics }`. With the new shipped `enabled: true`, five exact `toEqual` expectations in `supabaseDataProvider.test.ts` (`analytics: { trackEvents: false }` / `{ trackEvents: true }`) went red. The provider's behaviour is the intended one (plan 267-05 itself expects the closed-project `analytics` to equal the shipped `{ trackEvents: false, enabled: true }`).
- **Fix:** the five expectations gain `enabled: true`. Test file only; `supabaseDataProvider.ts` untouched. The file is outside this plan's `files_modified` (it is in plan 05's and 08's).
- **Files modified:** `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.test.ts`
- **Commit:** `4e239eb8a`

### Not changed, noted

- The `StoredNotificationSchema` docblock of `storedSettings.schema.ts` still carries planning references (`C5(b)`, `157.1-03`, `157.1-OVER-DISCLOSURE-AUDIT.md`). This plan did not touch that comment (only the `StoredSettingsSchema` docblock's list of strict levels and the `analytics` TSDoc), so it was left; the hygiene guard passes.
- The comment in `supabaseDataProvider.ts` above the closed-project `analytics` root ("the tracking switch is the only member the function answers") is plan 05's hunk to rewrite with `storedPublicSettings`.

## Notes for later plans

- `admin.email` is validated with `z.email()` (zod 4.6). Plan 03's SQL reader uses its own address rule; name both in its header (plan check N2).
- `isMailSenderName` counts code points; plan 04's SQL should use `char_length` (code points in Postgres UTF-8) for the same vectors.
- `DynamicSettings.analytics.enabled` is required, so any new fixture spelling a whole `analytics` object needs it.
- `FeatureListSchema` and `FEATURE_KEYWORD_PATTERN` are exported for plans 02 and 06.

## Commits

- `58daa873e` feat(267-01): feature, display-name and analytics-mode vocabularies in app-shared [package]
- `dfaf64c43` feat(267-01): per-project analytics, mail sender and contact keys in the stored schema and the settings type [package]
- `b8bb4befa` test(267-01): type-level parity of the stored settings and the settings type
- `4e239eb8a` fix(267-01): the closed-project settings carry the shipped analytics switch

## Threat Flags

None: no new endpoint, auth path or schema change at a trust boundary beyond the plan's threat model (T-267-01 to T-267-05 mitigated as planned).

## Self-Check: PASSED

All six created files exist; commits 58daa873e, dfaf64c43, b8bb4befa and 4e239eb8a are in the log.
