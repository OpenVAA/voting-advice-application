---
created: 2026-11-28
title: Persist contestant's preferred locale in user metadata
area: frontend
tags: [contestant, frontend, supabase, translations, bug]
keywords: [preferred-locale, user-metadata, send-email, user-settings, language]
source: "GitHub issue #569"
github_issues: [569]
files:
  - apps/frontend/src/lib/api/adapters/supabase/dataWriter/supabaseDataWriter.ts
  - apps/frontend/src/lib/api/base/dataWriter.type.ts
  - apps/supabase/supabase/schema/502-email-helpers.sql
  - apps/supabase/supabase/functions/send-email/index.ts
  - apps/frontend/src/routes/contestant/(protected)/settings/+page.svelte
resolves_phase: 203
status: completed
completed: 2026-12-02
completed_by: Phase 203 (plans 203-01, 203-02, 203-04)
resolution: "Phase 203 stores the candidate locale as user_metadata.preferred_locale and both readers use it; closed on tests/e2e-runs/waveB-final-full (872/872, 2026-12-02)"
---

# Persist contestant's preferred locale in user metadata

## Origin

Converted from GitHub issue [#569 refactor: make appLanguage property of User not Candidate](https://github.com/openvaa/voting-advice-application/issues/569) on 2026-11-28.

## Problem

A signed-in user's language is meant to live on the auth user, not on the entity, but the two readers disagree and no writer exists:

- `SupabaseDataWriter.getBasicUserData` reads `user.user_metadata.language` (default `'en'`) into `BasicUserData.language`.
- `resolve_email_variables` (`apps/supabase/supabase/schema/502-email-helpers.sql`) returns `COALESCE(raw_user_meta_data->>'preferred_locale','en')`, which the `send-email` Edge Function uses to pick a template per recipient.
- Nothing writes either key; `updateUserSettings` in `dataWriter.type.ts` is a commented-out TODO, and the Contestant App settings page has no language control.

Result: admin-sent bulk emails ignore the recipient's language. (Original issue #569 also allowed simply dropping a language setting and relying on the browser locale; the mail path is the part that cannot rely on the browser.)

## Solution

Pick one metadata key (e.g. `preferred_locale`) and use it in both readers. Write it automatically when a contestant signs in / changes UI language (from the Paraglide locale), or via an explicit setting in the Contestant App settings page through a new `updateUserSettings` writer method. Validate against supported locales.

## Resolution (Phase 203, 2026-12-02)

Closed by Phase 203; browser proof `tests/e2e-runs/waveB-203-04-green` (`candidate-mail` 3/3, red first in `waveB-203-04-red` and `-red-b`) and the green full run `tests/e2e-runs/waveB-final-full` (872/872).

- **Key:** `preferred_locale` in the user's `user_metadata`, read by both readers: `getBasicUserData` and `public.resolve_email_variables` (203-01, 203-02).
- **Writer:** `updateUserSettings` writes only `user_metadata.preferred_locale` and refuses a code the instance does not support; the protected Contestant layout load stores a changed, supported request locale once, before the gates, and never fails the page (203-02).
- **Fallback:** `resolve_email_variables` answers the stored locale only when it is well formed, else the project's default locale (not `en`), falls names back to that default, and returns it as a fifth column; `send-email` picks recipient locale, then project default, then the first template (203-01).
- **Migration:** taken as `00008_candidate_mail_locale_and_brand.sql`, renumbered `00010_candidate_mail_locale_and_brand.sql` at the wave B merge. **pgTAP:** `61-candidate-mail-locale.test.sql`, renamed `63-candidate-mail-locale.test.sql` at merge.
- **E2E:** `candidate-mail` tests 1 (`stores the language a candidate uses`) and 2 (`send-email uses each candidate’s language and the project default`).
