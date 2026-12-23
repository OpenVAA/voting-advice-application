---
phase: 267-per-project-settings-and-admin-contact
fixed_at: 2026-12-14T21:30:00Z
review_path: .planning/workstreams/multi-tenant/phases/267-per-project-settings-and-admin-contact/267-REVIEW.md
iteration: 1
findings_in_scope: 13
fixed: 13
skipped: 0
status: all_fixed
---

# Phase 267: Code Review Fix Report

**Fixed at:** 2026-12-14
**Source review:** `.planning/workstreams/multi-tenant/phases/267-per-project-settings-and-admin-contact/267-REVIEW.md`
**Iteration:** 1
**Scope:** all (WR-01..WR-06, IN-01..IN-07)

**Summary:**
- Findings in scope: 13
- Fixed: 13 (the logic fixes WR-01, WR-03, WR-04, IN-01 and IN-05 are marked "requires human verification" below)
- Skipped: 0

Each new or changed test was run red before its fix. Every schema change went into `schema/` and into the unmerged migration `00032_per_project_settings.sql`, with the manifest's sha256 for 00032 refreshed in the same commit.

## Fixed Issues

### WR-01: A malformed sibling analytics member turns a project's "analytics off" back on

**Status:** fixed: requires human verification (fail-closed rule)
**Commits:** `a25b84f6a`, `9e2726f62` (guard list), `8b0499c8c` (test through the selector)
**Files:** `apps/frontend/src/lib/api/adapters/supabase/utils/holdAnalyticsSwitch.ts` (new), `.../dataProvider/supabaseDataProvider.ts`, `packages/app-shared/src/data/schemas/storedSettings.schema.ts` (TSDoc), `scripts/assert-project-scoped-queries.mjs`, tests.
**Applied fix:** `holdAnalyticsSwitch(raw, parsed)` answers `enabled: false` whenever the stored switch is present and not `true`: a valid `false` beside a refused sibling, or an invalid switch value, which fails closed. An absent or `null` switch is treated as nothing stored. It is applied on all three paths: `getPublicAnalyticsSettings`, which feeds the server memo and so the relay and the client-error forward; the closed-project path; and the readable-row path. A stored `enabled: true` beside a refused member still falls back to the shipped root, as before. The tracking switch already fails closed, because its shipped default is `false`. Tests: provider cases for each path, including `{enabled:false, consentMode:'invalid'}` and `{enabled:'invalid'}`. The relay test uses the real provider read: switch off with a bad mode keeps nothing, an invalid switch keeps nothing, and a control with the switch on keeps the events. The client-error forward reads the same memo (`getPublicAnalyticsSettings`), so the provider tests cover it.

### WR-02: The public contact's SQL rule bypasses the zod address check and allows `mailto:` parameter injection

**Commit:** `4372f92d6`
**Files:** `apps/supabase/supabase/schema/512-project-settings-rpcs.sql`, `migrations/00032_per_project_settings.sql`, `migrations.manifest.json`, `tests/database/89-admin-contact.test.sql`, `apps/frontend/src/lib/api/adapters/supabase/dataProvider/supabaseDataProvider.ts`, `apps/frontend/src/lib/utils/email.ts`, `apps/frontend/src/lib/utils/email.test.ts` (new), `.claude/skills/database/schema-reference.md`.
**Applied fix:**
- **SQL:** `project_admin_contact` now applies zod's own `z.email()` regex, written as a POSIX ARE: `^([A-Za-z0-9_'+-]+\.)*[A-Za-z0-9_'+-]*[A-Za-z0-9_+-]@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$`, still capped at 254 characters.
- **pgTAP 89:** adds 9 refused vectors (query parameters/bcc, a second recipient, a fragment, angle brackets, a double quote, a percent sign, a non-ASCII local part, a one-letter TLD, a trailing dot) and one accepted address (apostrophe, plus, underscore, subdomain).
- **Provider:** places the RPC's answer only when `StoredSettingsSchema.shape.admin` accepts it. A refusal is reported once, without the address.
- **`getEmailUrl`:** percent-encodes every recipient character outside `A-Za-z0-9@._'+!$*~-`, so no recipient can add a parameter, recipient or fragment. `Feedback` and `ContactSupport` are unchanged.

### WR-03: An opt-in racing its admin grant's deletion survives the grant and revives on a re-grant

**Status:** fixed: requires human verification (concurrency)
**Commit:** `713e56e6e`
**Files:** `schema/512-project-settings-rpcs.sql`, `migrations/00032_per_project_settings.sql`, `migrations.manifest.json`, `tests/database/89-admin-contact.test.sql`.
**Applied fix:** `set_admin_contact_opt_in` now runs `PERFORM 1 FROM public.grants ... FOR KEY SHARE; IF NOT FOUND THEN RAISE 42501`. pgTAP 89 pins the lock through the grant row's `xmax`, which equals the current transaction id after the call, with a control before it. A manual two-session run: T1 opts in and holds its transaction for 3 s, and T2 deletes the grant. T2's DELETE waited about 2 s for T1's commit, and its trigger then left 0 opt-ins.

### WR-04: The analytics memo's read has no bound of its own, and a failing first read is retried on every request

**Status:** fixed: requires human verification (timing)
**Commit:** `edc5408a9`
**Files:** `apps/frontend/src/lib/server/analytics/projectAnalytics.ts`, `projectAnalytics.test.ts`.
**Applied fix:**
- **Read bound:** each read runs under `readTimeoutMs`, default `DEFAULT_READ_TIMEOUT_MS = 30_000`. On overrun the read is rejected and its `AbortSignal` is aborted. The memo's production read passes that signal into the Supabase client's `fetch` with `AbortSignal.any`.
- **Retry backoff:** after a failed read, `settingsFor` answers the memo's value at once (the last good value, or `undefined`) for `retryBackoffMs`, default `DEFAULT_RETRY_BACKOFF_MS = 5_000`. This holds for a failed first read and for a failed refresh.
- **Unchanged:** the 30 s bound is longer than the 10 s first-read wait, so the existing "late first answer serves the next call" behaviour and its test are kept.
- **Tests:** the backoff on a first read, on a refresh, and per project; the abort at the bound; a call during the backoff not waiting.

### WR-05: `projects.features` has a second, unaudited writer: the table-level INSERT grant

**Commit:** `34a8dd9a2`
**Files:** `schema/303-column-grants.sql`, `schema/100-tenancy.sql` (column comment), `migrations/00032_per_project_settings.sql`, `migrations.manifest.json`, `tests/database/88-project-features.test.sql`, `.claude/skills/database/schema-reference.md`.
**Applied fix:**
- **Grant:** `REVOKE INSERT ON public.projects FROM authenticated; GRANT INSERT (id, account_id, name, default_locale, open_for_voters, created_at, updated_at, status, locales) ...`, which is every column but `features`.
- **Unaffected:** `create_project` and `private.project_create` are definer functions. The service role's grants are untouched.
- **pgTAP 88 (+4):** the missing column privilege; an account admin's INSERT with a list is refused with 42501; one without a list lives and stays NULL. The 04/17/81 insert tests still pass.

### WR-06: The docs and TSDoc describe `mail.senderName` as in effect, but no mail reads it

**Commit:** `5cf772284`
**Files:** `apps/docs/.../configuration/app-settings/+page.md`, `.../environmental-variables/+page.md`, `packages/app-shared/src/settings/dynamicSettings.type.ts`, `packages/app-shared/src/data/schemas/storedSettings.schema.ts`, `packages/app-shared/src/settings/README.md`.
**Applied fix:** The docs and TSDoc now say the name is stored, validated and answered to the mail functions by `account_access_mail_settings`, and is not yet set on outgoing messages. The TSDoc adds `see phase 270`. Mail sending was not wired.

### IN-01: The relay reads the project's settings before its Sec-GPC and same-origin checks

**Status:** fixed: requires human verification (step order)
**Commit:** `a7da4ed93`
**Files:** `apps/frontend/src/lib/server/analytics/relay.ts`, `relay.test.ts`.
**Applied fix:** `Sec-GPC` and same-origin are now judged before `settingsFor`, because they read only headers. For an off or never-read project, the body is still never read. The test that pinned "reads nothing of the request" was deliberately changed to `read === ['headers']`, and so was the never-read case. New tests: a cross-origin request gets 403 without a settings read, whatever the project stores, and a GPC request gets 204 without a settings read.

### IN-02: `featureEnabled` swallows thrown errors without a trace

**Commit:** `1530836a7`
**Files:** `apps/frontend/src/lib/server/admin/requireFeature.ts`, `requireFeature.test.ts`.
**Applied fix:** `catch (e)` logs `log.error('featureEnabled: the feature list could not be read', { reason: <message> })`, the message only and no address, then answers `unknown`. Tests check the log call on a throw and its absence on success.

### IN-03: The SQL display-name rule diverges from `isMailSenderName` beyond the documented NBSP case

**Commit:** `a362a2187`
**Files:** `schema/502-email-helpers.sql`, `migrations/00032_per_project_settings.sql`, `migrations.manifest.json`, `tests/database/90-per-project-settings.test.sql`, `packages/app-shared/src/settings/mailSettings.test.ts`.
**Applied fix:**
- **Controls:** `!~ '[\x01-\x1f\x7f-\x9f<>"\\]'` replaces the locale-dependent `[[:cntrl:]]`, matching `\p{Cc}`.
- **Blank check:** `!~ '^[ \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$'` replaces `btrim`. This is JS `trim`'s white space, less the controls that are already refused.
- **Shared vectors:** pgTAP 90 and `mailSettings.test.ts` now use the same vectors. Refused: DEL, NEL, CSI, NBSPs alone, U+3000 alone, U+2028 alone, BOM plus a space. Accepted: an inner NBSP, and a lone zero-width space, which JS `trim` keeps.
- **Red run:** the white-space vectors failed before the fix. The C1 vectors already passed under this database's locale, which is the locale dependence the finding describes.

### IN-04: Comment hygiene: a touched comment keeps planning narrative

**Commit:** `586e39d95`
**Files:** `apps/frontend/src/routes/admin/(protected)/argument-condensation/+page.server.ts`, `.../question-info/+page.server.ts`.
**Applied fix:** Dropped the clause about "the drift this phase exists to remove". Each comment now says that both actions open with the same four lines: the same admin gate, then the same `llm` gate.

### IN-05: The opt-in is ended only on a grant DELETE

**Status:** fixed: requires human verification (trigger condition)
**Commit:** `5581fe53f`
**Files:** `schema/512-project-settings-rpcs.sql`, `migrations/00032_per_project_settings.sql`, `migrations.manifest.json`, `tests/database/89-admin-contact.test.sql`, `.claude/skills/database/SKILL.md`, `.claude/skills/database/schema-reference.md`.
**Applied fix:** The trigger now fires `AFTER DELETE OR UPDATE OF user_id, scope, role, target_id`. The function body is unchanged: it judges `OLD` and re-checks for a remaining project-admin grant. pgTAP 89 adds two checks: an update that keeps the grant an admin grant keeps the opt-in, and admin to editor ends it.

### IN-06: An invalid stored analytics member is reported again on every memo refresh

**Commits:** `88e6bf925`, `04bf04195` (reached through the selector)
**Files:** `supabaseDataProvider.ts`, `utils/parseOutcome.ts` (an optional `{ report: false }`), `apps/frontend/src/lib/api/dataProvider.ts` (re-exports `reportPublicAnalyticsRefusal` and `ParseIssue`), `apps/frontend/src/lib/server/analytics/projectAnalytics.ts`, tests.
**Applied fix:** `getPublicAnalyticsSettings` now answers `{ settings, issues }` and does not log. `createReportingRead` wraps the memo's read and reports a project's refusal only when its issues differ from the last ones reported for that project. A clean read resets that, so a refusal that comes back is reported again. The default reporter uses the same `SETTINGS_PARSE_FAILURE_MESSAGE` event, with paths only.

### IN-07: The env-pair guard calls a vanished or unreadable subdirectory "the scan root"

**Commit:** `64da4796a`
**Files:** `scripts/assert-env-pair-registry.mjs`, `packages/dev-seed/tests/assertEnvPairRegistryGate.test.ts`.
**Applied fix:** The message now reads `could not read '<dir>' under the scan root '<root>'`, and the root keeps `the scan root '<root>'`. The test checks the message.

### Other commits

- `8d2c08d6d` style(267): Prettier formatting of `schema/512` (the trigger's column list) and pgTAP 88/89/90. No behaviour change. Schema equivalence was re-run after it and is EQUAL.

## Gates (final tree, HEAD `8d2c08d6d`)

| Gate | Result |
| --- | --- |
| `yarn db:reset` | pass |
| `yarn workspace @openvaa/supabase test:db` | PASS: 98 files, 4677 tests (pgTAP 88 +4, 89 +14, 90 +9) |
| `yarn check:schema-equivalence` | EQUAL (run after the last schema change and again after the format commit) |
| `yarn assert:migrations-frozen` | pass: 32 migrations, the manifest matches (00032 sha `368a7ccd…`) |
| `yarn db:lint:sql` | exit 0: 0 errors, 3 warnings, all existing "foreign keys without indexes" warnings on tables not touched here |
| `yarn db:types` | exit 0, no diff (no signature changed) |
| `yarn test:unit` | all green except the known unrelated `labelWrap.test.ts`. The run after the selector fix covered the analytics, api, utils, guard and admin-route tests: 3184 passed. dev-seed guards: 130 passed |
| `yarn lint:check` (includes `typecheck` and every `assert:*`) | exit 0 |
| `yarn typecheck` | 25/25 |
| `yarn format:check` | clean |

E2E was not run here; the orchestrator runs it.

---

_Fixed: 2026-12-14_
_Fixer: Claude (gsd-code-fixer)_
_Iteration: 1_

## Full E2E after the fixes (orchestrator)

After `yarn build` and `yarn db:reset` on `4995f9a59`: `tests/e2e-runs/267fix-full` 1034/1034 (0 failed, 0 skipped, 0 flaky, exit 0, no void marker), every one of 138 projects at its `266-full` count; `tests/e2e-runs/267fix-full-consent-free` 7/7 (exit 0, no void). Delta 0. A full run was made rather than targeted runs because the fixes reach `getAppSettings`, which serves nearly every page.
