---
phase: 203-candidate-mail-in-the-candidates-language-and-brand
plan: 01
subsystem: database, edge-functions
tags: [supabase, pgtap, migration, send-email, i18n]
requires: []
provides:
  - "resolve_email_variables: well-formed stored locale else projects.default_locale; fifth column default_locale; names fall back to the project default"
  - "public.account_access_mail_settings(uuid) -> jsonb, service_role only (consumed by 203-03)"
  - "send-email pickTemplateLocale: recipient locale -> project default -> first template"
affects: [203-03, 203-04, 201, 202]
tech-stack:
  added: []
  patterns: ["RETURNS TABLE change = DROP + CREATE + REVOKE/GRANT again in the migration"]
key-files:
  created:
    - apps/supabase/supabase/tests/database/63-candidate-mail-locale.test.sql
    - apps/supabase/supabase/migrations/00008_candidate_mail_locale_and_brand.sql
  modified:
    - apps/supabase/supabase/schema/502-email-helpers.sql
    - apps/supabase/supabase/migrations.manifest.json
    - apps/supabase/supabase/tests/database/07-rpc-security.test.sql
    - apps/supabase/supabase/tests/database/21-entity-organization.test.sql
    - apps/supabase/supabase/functions/send-email/templateVars.ts
    - apps/supabase/supabase/functions/send-email/templateVars.test.ts
    - apps/supabase/supabase/functions/send-email/index.ts
    - packages/supabase-types/src/database.ts
    - packages/supabase-types/src/database.overrides.ts
    - packages/supabase-types/RPC-NULLABILITY.md
    - apps/docs/src/routes/(content)/developers-guide/backend/email/+page.md
    - .claude/skills/database/SKILL.md
    - .claude/skills/database/schema-reference.md
decisions:
  - "Stored preferred_locale is trusted only when it matches ^[a-z]{2,3}(-[A-Z]{2})?$; otherwise the project default locale"
  - "account_access_mail_settings is LANGUAGE sql STABLE invoker, service_role only, filtering keys in SQL; not a census entry (censuses list SECURITY DEFINER only)"
  - "pgTAP file named 63- directly (wave rule) instead of 61-"
metrics:
  completed: 2026-12-01
  tasks: 4
---

# Phase 203 Plan 01: Candidate mail locale (database and send-email) Summary

`resolve_email_variables` now answers a candidate's well-formed stored `preferred_locale` or the project's `default_locale` (never a hard-coded `en`), returns that default as a fifth column, and `send-email` picks recipient locale → project default → first template. A service-role-only reader `account_access_mail_settings(uuid)` gives the account-access mails the project's default locale and its `dynamic.appName` / `accountAccess.*` overrides.

## Key facts for the orchestrator

- **Migration:** `00008_candidate_mail_locale_and_brand.sql` (highest on the branch + 1). It becomes `00010` at merge in wave order 201, 202, 203; recompute its manifest sha. Its content does not depend on its number.
- **pgTAP file:** `63-candidate-mail-locale.test.sql` (final prefix used directly), `plan(30)`. `07-rpc-security.test.sql` went `plan(44)` → `plan(47)` (three privilege assertions for the new function, outside the definer censuses). Suite: 67 files, 3091 tests, PASS.
- **Last code commit:** `e4de64521`.

## Commits

| Task | Commit | Subject |
| ---- | ------ | ------- |
| 1 | `db3eac384` | test(203-01): add failing pgTAP proof of the candidate mail locale fallback and mail settings reader |
| 2 | `a7045fa37` | feat(203-01): resolve a candidate's mail locale with the project default and add the account-access mail settings reader [db] |
| 3 | `e400b00df` | feat(203-01): send-email picks the recipient's locale, then the project default, then the first template |
| 4 | `e4de64521` | chore(203-01): regenerate database types for the mail locale column and settings reader |

## Verification (fast checks; evidence in `evidence/203-01-db.md`)

- pgTAP file 63 red on today's schema (tests 2-3, 5-10, 12-13 `not ok`, Section III aborted at the missing column; every other file passed), green after the migration (30/30), whole suite green, twice, each in a locked shell that reset the database to this tree (applied = tree = 00001..00008).
- `pickTemplateLocale` unit cases red (6× "is not a function"), then green; `apps/supabase` unit tests 1321/1321.
- `db:lint:sql`, `check:schema-equivalence` (EQUAL), `assert:migrations-frozen`, deno typecheck, `yarn build --filter=@openvaa/supabase-types...`, `TURBO_ENV_MODE=loose yarn lint:check` (incl. every workspace's typecheck, `assert:rpc-nullability`, `assert:comment-hygiene`): all exit 0.

## Deviations from Plan

1. **[Rule 1 - Bug] `21-entity-organization.test.sql` pinned 4 output columns.** Its `resolve_email_variables declares 4 output columns` assertion would turn red with the fifth column; changed to 5 in the Task 2 commit (`a7045fa37`).
2. **[Wave rule] pgTAP prefix 63 used directly** instead of the plan's `61-` (rules file, rule 5).
3. **[Rule 2] Extra pgTAP cases** beyond the plan's list: a region locale (`sv-FI`) answered as stored, a non-string stored value, `translationOverrides` that is not an object, the answer's exact top-level keys, and `resolve_email_variables`' privileges re-asserted after its DROP/CREATE. Project B's default locale is set to `sv` so "that project's default" is told apart from `en`/`fi`.
4. **`RPC-NULLABILITY.md` § 1 line citations of `send-email/index.ts`** (`:134`, `:169`, already stale) updated to the current lines (`:131`, `:162-163`).
5. **`check:schema-equivalence` was run under the e2e lock**: its isolated instance names (`eq-m`, `eq-s`) are shared by every worktree, so a sibling running it at the same time would collide.

## Deferred E2E

No browser run of its own (plan's explicit deferral). For the orchestrator's wave run: plan 04's `candidate-mail` test 2 (`send-email uses each candidate's language and the project default`) is this plan's browser proof; its red half needs this plan's `send-email/index.ts` diff (`a7045fa37`^..`e400b00df`, only `e400b00df` touches it) reverse-applied. The projects that could notice the changed `resolve_email_variables` are judged by the full run; expected test-count delta from this plan alone: 0.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register (T-203-01..04 mitigated as planned: format check, service-role-only EXECUTE asserted, grant-reach guard kept, keys filtered in SQL).

## Self-Check: PASSED

Files exist (migration, test file, evidence); commits `db3eac384`, `a7045fa37`, `e400b00df`, `e4de64521` are on the branch.
