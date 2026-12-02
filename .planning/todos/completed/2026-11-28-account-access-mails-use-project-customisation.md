---
created: 2026-11-28
title: Use project customisation in account-access mail texts
area: supabase
tags: [contestant, admin, supabase, translations, improvement]
keywords: [email-templates, app-name, translation-overrides, account-access, edge-function]
source: "GitHub issue #758"
github_issues: [758]
files:
  - apps/supabase/supabase/functions/account-access/mailTemplates.ts
  - apps/supabase/supabase/functions/account-access/index.ts
  - apps/supabase/supabase/schema/502-email-helpers.sql
  - packages/app-shared/src/data/schemas/storedCustomization.schema.ts
resolves_phase: 203
status: completed
completed: 2026-12-02
completed_by: Phase 203 (plans 203-01, 203-03, 203-04)
resolution: "Phase 203 account-access mails carry the project app name and accountAccess overrides; closed on tests/e2e-runs/waveB-final-full (872/872, 2026-12-02)"
---

# Use project customisation in account-access mail texts

## Origin

Converted from GitHub issue [#758 feat[backend]: refactor email templates](https://github.com/openvaa/voting-advice-application/issues/758) on 2026-11-28.

## Problem

The `account-access` Edge Function's sign-in, recovery and address-confirmation mails are fixed texts in seven locales in `apps/supabase/supabase/functions/account-access/mailTemplates.ts`, because an Edge Function cannot import the frontend's Paraglide catalogues. They use generic product words; a publisher cannot put the VAA's name (`appName`) in them or override their wording the way `app_customization.translationOverrides` overrides frontend strings. The file carries a TODO about this. Mail locale comes from the request, not from a stored user preference.

## Solution

Expose `appName` (and possibly mail-specific overrides) in a place the function can read (e.g. `app_settings`/customization via a security-definer RPC), substitute it into the templates, and let translation overrides for mail keys replace the fixed sentences. Consider falling back to the user's stored preferred locale when the request names none. Keep the 'text and html from the same sentences' builder; update mailTemplates.test.ts.

## Resolution (Phase 203, 2026-12-02)

Closed by Phase 203; browser proof `tests/e2e-runs/waveB-203-04-green` (`candidate-mail` 3/3, red first in `waveB-203-04-red-c`) and the green full run `tests/e2e-runs/waveB-final-full` (872/872).

- **Reader:** `public.account_access_mail_settings(uuid)` (service_role only) answers a project's default locale and only the overrides the mails read, `dynamic.appName` and the `accountAccess.` keys (203-01, migration `00010_candidate_mail_locale_and_brand.sql` after the merge renumbering).
- **Mails:** `account-access/mailTemplates.ts` puts the app name in every subject (`{appName}: …`), the project's `dynamic.appName` override or else the catalogue name, checked to be a single line; each sentence may be overridden per locale by `accountAccess.<mail>.<part>` and enters the mail as escaped text; both mail paths read the settings and fall back to the project's default locale, and a failed read renders the shipped texts (203-03).
- **Instance limit:** an instance's name reaches the mails only through its imported `app_settings.customization.translationOverrides['dynamic.appName']`; `instance/messages` does not reach an Edge Function.
- **E2E:** `candidate-mail` test 3 (`account-access mails carry the project’s name and overrides`).
