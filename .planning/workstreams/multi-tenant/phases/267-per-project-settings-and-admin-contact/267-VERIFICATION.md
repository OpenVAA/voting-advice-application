---
phase: 267-per-project-settings-and-admin-contact
verified: 2026-12-14T20:45:00Z
status: passed
score: 6/6 roadmap success criteria verified (5/5 requirements satisfied)
overrides_applied: 0
operator_narrowings:
  - requirement: CFG-02 (criterion 1)
    item: "267-OPERATOR-ROUND.md Q1 (star)"
    effect: "mail.senderName is stored, validated (schema and SQL rule) and answered to every mail function's read (account_access_mail_settings.senderName), but no mail carries it yet; the sender stays SMTP_FROM until EDGE-03 (Phase 270). No file under apps/supabase/supabase/functions/ changed. Accepted operator decision, recorded in REQUIREMENTS.md CFG-02; not a gap."
  - requirement: STATIC-01 (criterion 3)
    item: "267-OPERATOR-ROUND.md Q1 (star)"
    effect: "The mail reply-to is answered to the mail functions (account_access_mail_settings.adminContact = project_admin_contact) but not set on a message until EDGE-03 (Phase 270). Feedback and contact support read the resolved contact now."
  - requirement: STATIC-01 (criterion 3)
    item: "267-OPERATOR-ROUND.md Q2 (operator answer, 2026-12-14)"
    effect: "The public contact is the project's explicit admin.email, else the static admin.email; an opted-in admin is never published. The opt-in is recorded in private.admin_contact_opt_ins and listed only by the definer-only private.project_contact_recipients for Phase 270.1's notifications."
  - requirement: STATIC-01 / criterion 4
    item: "267-OPERATOR-ROUND.md Q5 (star)"
    effect: "Criterion 4's leak test is pgTAP 89 section 5 (red on a planted public reader) plus the data-provider serialized-settings unit case; no E2E spec, delta 0."
---

# Phase 267: Per-Project Settings and Admin Contact Verification Report

**Phase Goal:** The settings a tenant would want different are per project, with the deployment's values as defaults, and each project has its own admin contact without leaking an admin's address.
**Verified:** 2026-12-14T20:45:00Z
**Status:** passed
**Re-verification:** No (initial verification)

## Goal Achievement

### Observable Truths (roadmap success criteria)

| # | Truth | Status | Evidence |
|---|-------|--------|----------|
| 1 | Analytics consent mode, visit-id mode and mail sender display name read from stored settings with env/build fallback; bank-ID modes and overrides documented and two-project tested | VERIFIED (Q1 narrowing) | `StoredSettingsSchema.analytics` gains `enabled`/`consentMode`/`visitIdMode`, `mail.senderName`, `admin.email` (strict objects). `get_public_app_settings` (00032, schema 106) answers the three analytics members; `getPublicAnalyticsSettings(projectId)` parses them; `effectiveModes`/`effectiveProjection` (`lib/analytics/effectiveProjection.ts`) apply each stored mode else the deployment's env mode, wired in the browser (`trackingService.svelte.ts:106`) and in the relay (`relay.ts:117`). `account_access_mail_settings` answers `senderName` filtered by the header-safe rule (service_role only). pgTAP 90 (two projects: registration modes, overrides, display name, contact, analytics each answered per project) passes; docs updated (bank-authentication, registration, app-settings pages). Display name not yet on a message (Q1, Phase 270 EDGE-03). |
| 1a | With the analytics switch off the relay sends nothing, page-view included; a test sees an event with it on and none with it off | VERIFIED | `relay.ts`: after provider `none`, `settingsFor(project)`; `undefined` or `enabled === false` returns 204 before any request read. `relay.test.ts` "queues the pageview and the event with the switch on, and nothing with it off" plus a body-read Proxy case and its control. Client errors follow the same memo (`clientErrors/runtime.ts` `enqueueWhenAnalyticsOn`). Memo is project-keyed (`projectAnalytics.ts`), fail-closed only before a first read (A10). Unit run green in my run. |
| 1b | Feature list written only by account/global admin (project admin refused, pgTAP); LLM jobs refuse on the server without `llm`, seen failing with the check removed; default keeps today's behaviour | VERIFIED | `projects.features` (no table UPDATE grant), `deployment_settings.default_features DEFAULT '{llm}'`, `set_project_features` requires `account.manage_projects` on the project's account; `project_features` requires `project.read_structure`. pgTAP 88 pins project admin, project editor, other-account admin and anon refused 42501 with the list unchanged, and project admin/editor reading `{llm}`. `requireFeatureAction(..., 'llm')` follows the admin gate in both `argument-condensation` and `question-info` `+page.server.ts` actions (403/503), plus a 404 `load`; these are the only callers of `condenseArguments`/`generateQuestionInfo`. Removed-check control recorded red in 267-06-SUMMARY (`1 failed | 42 passed` per page). Default `{llm}` and a green full run show single-mode behaviour unchanged. |
| 2 | Schema and type agree for every added key (type-level test fails on drift); a project storing none behaves like the default: full E2E single-mode green, no fixture change | VERIFIED | `storedSettings.parity.test.ts` `expectTypeOf` for `analytics`, `mail`, `admin`; checked by svelte-check (`yarn workspace @openvaa/frontend typecheck`: 0 errors in my run); two planted drifts recorded red in 267-01-SUMMARY. `git diff --stat 976329ec6..HEAD -- tests/tests tests/playwright.config.ts packages/dev-seed/src/templates` empty. `tests/e2e-runs/267-full/results.json`: expected 1034, unexpected 0, flaky 0, skipped 0; `exit`/`wrapper-exit` 0; no VOID marker; head `534fa3e26` (tip differs only in `.planning/`); per-project counts equal `266-full` across all 138 projects (0 diffs, computed). |
| 3 | Feedback, contact support and mail reply-to read one resolved contact (explicit, else static); opt-in recorded, makes admin a Phase 270.1 recipient, never published | VERIFIED (Q1, Q2 narrowings) | `project_admin_contact` answers only the explicit, well-formed `settings.admin.email` else NULL. `SupabaseDataProvider.getAppSettings` places `{ email }` over the settings on every branch, else leaves static `admin.email`; `Feedback.svelte` and `ContactSupport.svelte` read `appSettings.admin.email`. `account_access_mail_settings.adminContact` = `project_admin_contact` (reply-to answered, not yet set: Phase 270). `set_admin_contact_opt_in` (direct project-admin grant only, audited `contact.opt_in`), `private.admin_contact_opt_ins` (RLS on, all API privileges revoked), `private.project_contact_recipients` (no API role executes), A13 trigger on `grants`. `setAdminContactOptIn` in the admin writer. |
| 4 | No project admin's address reaches anon or a project editor through any public answer; a test is seen failing on a planted leak; phase closes on a green full E2E run | VERIFIED (Q5) | pgTAP 89 section 5: as anon and as a project editor, with two admins opted in, settings rows, `get_public_app_settings` and `project_admin_contact` (with and without explicit contact) hold neither address; recipients and `admin_project_people` refused 42501. Planted leak (contact reader answering the first recipient) recorded red on #53/#73/#82 in 267-03-SUMMARY. `account_access_mail_settings` is service_role only. Data-provider unit case on the serialized settings (red recorded in 267-08-SUMMARY). Full run green as in row 2; `267-full-consent-free` 7/7, exit 0. |

**Score:** 6/6 truths verified

### Required Artifacts

| Artifact | Expected | Status | Details |
|----------|----------|--------|---------|
| `apps/supabase/supabase/migrations/00032_per_project_settings.sql` | feature list, opt-ins, contact, re-issued readers | VERIFIED | 461 lines; `yarn assert:migrations-frozen`: 32 match the manifest; `check:schema-equivalence`: EQUAL |
| `schema/100,106,109,110,112,502,512` | declarative schema | VERIFIED | equal to the migrations |
| pgTAP 88, 89, 90 (+ 07, 38, 63, 64, 83 updated) | refusals, leak test, two-project test | VERIFIED | full `test:db` in my run: 98 files, 4650 tests, PASS (no leftover-row failure) |
| `packages/app-shared/src/settings/{analyticsSettings,features,mailSettings}.ts`, `storedSettings.schema.ts`, `dynamicSettings*.ts` | contract | VERIFIED | app-shared settings/schema tests 192/192 |
| `apps/frontend/src/lib/api/adapters/supabase/storedSettings.parity.test.ts` | type-level parity | VERIFIED | svelte-check 0 errors |
| `lib/analytics/effectiveProjection.ts`, `lib/server/analytics/{projectAnalytics,relay,runtime}.ts`, `lib/server/clientErrors/runtime.ts` | per-project analytics | VERIFIED, WIRED | relay and tracking service import it; runtime passes `projectAnalytics.settingsFor` |
| `lib/server/admin/requireFeature.ts` + two `+page.server.ts` | `llm` gate | VERIFIED, WIRED | |
| `supabaseAdminWriter.ts` `setProjectFeatures`/`getEnabledFeatures`/`setAdminContactOptIn` | typed methods | VERIFIED | unit green; integration recorded 10/10 in 267-06 |
| `supabaseDataProvider.ts` `getPublicAnalyticsSettings`, contact read | data flow | VERIFIED | |

### Key Link Verification

| From | To | Via | Status |
|------|----|-----|--------|
| relay | `get_public_app_settings` | `projectAnalytics.settingsFor` -> `getPublicAnalyticsSettings(project)` (anon client) | WIRED |
| browser send policy | stored switch/modes | `effectiveProjection(projection, appSettings.analytics)` | WIRED |
| LLM actions/pages | `project_features` | `requireFeatureAction`/`featureEnabled` -> `getEnabledFeatures` | WIRED |
| root settings | `project_admin_contact` | `getAppSettings` `withContact` | WIRED |
| Feedback / ContactSupport | resolved contact | `appSettings.admin.email` | WIRED |
| mail functions | senderName / adminContact | `account_access_mail_settings` answer | ANSWERED, not consumed (Q1, Phase 270) |

### Behavioral Spot-Checks

| Behavior | Command | Result | Status |
|----------|---------|--------|--------|
| pgTAP suite | `yarn workspace @openvaa/supabase test:db` | 98 files, 4650 tests, PASS | PASS |
| Frontend phase unit tests | `vitest run` relay, projectAnalytics, clientErrors runtime, requireFeature, requireAdminIdentity, supabaseDataProvider, parity, effectiveProjection, trackingService, supabaseAdminWriter | 18 files, 652 tests passed | PASS |
| Type-level parity | `yarn workspace @openvaa/frontend typecheck` | 0 errors, 0 warnings | PASS |
| app-shared contract | `vitest run src/settings storedSettings.schema.test.ts` | 7 files, 192 tests | PASS |
| Migrations | `assert:migrations-frozen`, `check:schema-equivalence` | 32 match; EQUAL | PASS |

### Probe Execution

Not applicable: no probe is declared by the phase.

### E2E Evidence (not re-run)

| Run | Head | Exit / wrapper-exit | Void | Result | Baseline |
|-----|------|---------------------|------|--------|----------|
| `tests/e2e-runs/267-full` | `534fa3e26` | 0 / 0 | no | 1034 expected, 0 unexpected/flaky/skipped, 138 projects | `266-full` 1034, per-project counts identical |
| `tests/e2e-runs/267-full-consent-free` | `534fa3e26` | 0 / 0 | no | 7 expected, 0 unexpected | `266-full-consent-free` 7 |

`534fa3e26..4dd92478b` touches only `.planning/` files.

### Requirements Coverage

| Requirement | Description | Status | Evidence |
|-------------|-------------|--------|----------|
| CFG-02 | prioritised (a) items per project, env default | SATISFIED (Q1 narrowing) | rows 1; bank-ID/overrides via pgTAP 90 and docs; fifth bullet by CONFIG-AUDIT § 4 |
| CFG-03 | schema/type parity; no-keys project = default | SATISFIED | row 2 |
| CFG-04 | one stored switch turns analytics off | SATISFIED | row 1a |
| CFG-05 | feature keyword list, account/global writers, server gate, `{llm}` default, no schema change per keyword | SATISFIED | row 1b; keywords validated by pattern, not an enum |
| STATIC-01 | resolved contact, opt-in recorded, never published | SATISFIED (Q1, Q2 narrowings) | rows 3, 4 |

No orphaned requirement: REQUIREMENTS.md maps exactly these five to Phase 267.

### Anti-Patterns Found

None. No TBD/FIXME/XXX/TODO/HACK added under `apps/`, `packages/`, `scripts/`; no `.planning/` path, plan number or D-id cited in added code lines. The one deferred item (env-pair guard race) is resolved by `00e4c6f38` with tests.

### Human Verification Required

None. No plan carries a `<human-check>` block; the narrowed wire behaviour (headers on mail) belongs to Phase 270.

### Notes (informational, not gaps)

- No fixture stores `analytics.enabled: false` or `admin.email`, so the full E2E run exercises only the nothing-stored paths; the off switch and the answered contact are proven by unit and pgTAP tests.
- Criterion 4's pgTAP leak test enumerates the known anon/editor readers; a future new public reader would need adding to section 5 to be covered.
- The SQL contact rule and zod `z.email()` differ at the edges (length > 254, one-letter TLD); the visible contact follows the SQL answer (267-03-SUMMARY).

### Gaps Summary

No gaps. All six success criteria hold in the code, with the operator's Q1, Q2 and Q5 narrowings named above and recorded in REQUIREMENTS.md (CFG-02, STATIC-01); Phase 270 (EDGE-03) carries the display name and reply-to onto the wire, and Phase 270.1 delivers the opt-in recipients' notifications.

---

_Verified: 2026-12-14T20:45:00Z_
_Verifier: Claude (gsd-verifier)_
