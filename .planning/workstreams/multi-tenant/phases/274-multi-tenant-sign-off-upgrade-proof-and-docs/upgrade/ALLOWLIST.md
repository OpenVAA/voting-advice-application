# Upgrade allowlist: the intended single-mode differences, v2.21 → tip

**Fixed:** 2026-12-21, before any stack step of the upgrade proof (274-05 Task 1; S4 ★ (a), D-11). It is derived from research F12 and from reading `git diff 1fe3f8ec2 HEAD` of `apps/supabase/supabase/migrations`, `apps/frontend/src/app.html` and the `renderHtmlRoot` part of `apps/frontend/src/hooks.server.ts`, never from an observed diff. It is committed once and not edited after the `after` snapshot is seen; an accepted difference outside it is recorded as an amendment in `274-UPGRADE-PROOF.md`, with the operator's word and date.

**Rule.** Every observable `snapshot.sh` writes is compared by `compare.sh`. A difference matched to an item below is printed with that item's id; any other difference is printed `UNLISTED`. Each `*-added.json` file is checked against A9's expected values, and an unmatched value fails the comparison as an `UNLISTED` line does. **Anything not listed is not allowed.** The items match the passage "Upgrading a single-project deployment" of `apps/docs/src/routes/(content)/developers-guide/deployment/+page.md:347-367` (274-03): its list items are A1, A2, A4, A5, A6, A7 and A8, and its "one file a deployment may have to edit" is A3.

The deployment under proof: one project (a fresh `PUBLIC_PROJECT_ID`), bootstrapped by v2.21's `infra/scripts/bootstrap.sql` with default locale `en`, `open_for_voters` true and candidate registration `email`, seeded by v2.21's dev-seed `default` template, no stored locale list, no `mail.senderName`, no `admin.email` in its settings, no `MAIL_REPLY_TO`, no tenant zone.

## A1 Contact support becomes the support form

- **Observables:** `http.tsv` columns `mailto`, `contact_support` and `support_form` of `/contestant/help`, `/contestant/login` and `/admin/login`.
- **Expected after:** `/contestant/help`: the `mailto:` link of the contact entry is gone (`mailto` falls by the base's count of that entry) and the inline support form is present (`support_form` 1); its contact button (`contact_support`) is no longer rendered there. `/contestant/login` and `/admin/login`: the contact-support entry appears (`contact_support` ≥ 1, `mailto` 0). The Admin App gains a Support page (`/admin/support`, behind sign-in; not observed here).
- **Source:** base `apps/frontend/src/routes/contestant/help/+page.svelte:46` (`<ContactSupport action="email" …>`, a `mailto:` built by `getEmailUrl` in base `ContactSupport.svelte`); tip `apps/frontend/src/routes/contestant/help/+page.svelte:57` (`<SupportForm variant="inline" …>`), `apps/frontend/src/lib/dynamic-components/support/SupportForm.svelte:268` (`data-testid="support-form"`), `apps/frontend/src/routes/contestant/login/+page.svelte:208`, `apps/frontend/src/routes/admin/login/+page.svelte:235`, `apps/frontend/src/lib/dynamic-components/contactSupport/ContactSupport.svelte:148,156` (`data-testid="contestant-contact-support"`), `apps/frontend/src/routes/admin/[[project=uuid]]/(protected)/support/`. Research F12 item 1.

## A2 Locale prefixes of the default and of an unoffered locale redirect

- **Observables:** `http.tsv` row `/<default>/` (`/en/`): `status`, `location`, and the page columns (`lang`, `data_project_id`, `title`, counts), which a redirect answers empty.
- **Expected after:** `/en/` answers `307` with `location` `/`. An unoffered prefix answers 307 too, but with `projects.locales` NULL every supported locale is offered, so no unoffered prefix exists here (not observable). `/<other offered>/` (`/fi/`) is **unchanged** except A12's attributes.
- **Source:** tip `apps/frontend/src/lib/server/i18n/localePrefixRedirect.ts:9-17`, `apps/frontend/src/hooks.server.ts:19,214`; base `apps/frontend/paraglide.options.ts` (strategy `url`, `cookie`, `baseLocale`; no redirect handle). Research F12 item 2.

## A3 Removed static keys refused at build

- **Observables:** none here (a build-time refusal of `dataAdapter` or `publisherLogo` in `instance/staticSettings.json`; the proof's trees set neither). Not observable; the real consumer's overlay builds unchanged (274-04 § CLOSE-03 static evidence, D-15).
- **Source:** `packages/app-shared/src/settings/resolveStaticSettings.ts:17-25`. Research F12 item 3.

## A4 Logo

- **Observables:** none in the snapshot (the header's logo image). Not observed.
- **Expected after:** the project's stored `publisherLogo`, else the OpenVAA logo.
- **Source:** `apps/frontend/src/lib/dynamic-components/appLogo/AppLogo.svelte`. Research F12 item 4.

## A5 Analytics events stamped with project and host

- **Observables:** none without a provider (the deployment sets no `ANALYTICS_PROVIDER` value that sends). Not observable here; recorded so.
- **Source:** `apps/frontend/src/lib/server/analytics/providers/posthog.ts:38,54`. Research F12 item 5.

## A6 Edge Function log lines are JSON objects

- **Observables:** `edge-log.txt` (each line's level, whether it is a JSON object, its keys, and the `project` of a `call` line).
- **Expected after:** every line the `account-access` recovery writes is one JSON object; its `call` line carries `project` equal to the fresh project id. Any change of the lines' form, keys or count is A6.
- **Source:** tip `apps/supabase/supabase/functions/account-access/index.ts` (one JSON object per line, CLAUDE.md § Backend), `apps/docs/src/routes/(content)/developers-guide/backend/edge-functions/+page.md` § Logs. Research F12 item 6.

## A7 Mail From display name and Reply-To unchanged while nothing is set

- **Observables:** `mail.json` `from_name`, `reply_to_present`, `reply_to_domain`, and also `messages`, `link_origin`, `link_path`, `link_params`.
- **Expected after:** **equal to before.** A7 allows no difference: it is listed so that `compare.sh` checks these fields equal (a difference here prints `UNLISTED (A7 requires equal)`).
- **Source:** tip `apps/supabase/supabase/functions/_shared/mailTransport.ts:95-110` (`from` is `SMTP_FROM` unchanged with no sender name; Reply-To absent with no contact and no `MAIL_REPLY_TO`); `apps/supabase/supabase/functions/_shared/signInLink.ts` (`<origin>/<locale>/auth/confirm` at both trees, `next=/admin` for the Admin App at both). Research F12 item 7.

## A8 An archived project refuses feedback

- **Observables:** none (the project is `active`). Not reachable here.
- **Source:** `apps/supabase/supabase/migrations/00039_feedback_refused_when_archived.sql:4,9`. Research F12 item 8.

## A9 Schema additions, with their defaults

- **Observables:** `project-domains-table.txt` (`absent` → `present`), `project-added.json`, `deployment-settings-added.json`, and in `row-counts.txt` a row of a table the migrations add.
- **Expected after** (each file must equal exactly; before, each `*-added.json` is `{}` because the columns do not exist):
  - `project-added.json`: `{"features": null, "locales": null, "status": "active"}` — `projects.status` `NOT NULL DEFAULT 'active'` (`00038_tenancy_data_model.sql:14-15`), `projects.locales text[]` NULL (`00038:615-616`), `projects.features text[]` NULL (`00041_per_project_settings.sql:33-34`).
  - `deployment-settings-added.json`: `{"default_features": ["llm"], "default_served_entity_types": {"candidate": {"registrationModes": []}}, "reserved_subdomains": [], "tenant_zone": null}` — `00038:34-49` (`tenant_zone` no default, `reserved_subdomains` `'{}'`, `default_served_entity_types` `'{"candidate": {"registrationModes": []}}'`), `00041:58-59` (`default_features` `'{llm}'`).
  - New tables: `public.project_domains` (`00038:58`; **0 rows**, see `project-domains-count.txt`, which is never allowed to differ from 0), `private.admin_contact_opt_ins` (`00041:231`), `public.support_tickets` (`00045_support_tickets.sql:10`). A `row-counts.txt` line for one of them is A9 only with count 0.
  - `public.admin_audit_log` gains `account_id`, `subject_user_id`, `details` (`00040_authority_queue_and_audit.sql:20-27`); its rows are not snapshotted beyond `row-counts.txt`, which must not change.

## A10 New keys of the two published settings functions

- **Observables:** `public-app-settings.json`, `mail-settings.json`.
- **Expected after:** every key present before keeps its value; the keys added hold, for a project that set nothing:
  - `get_public_app_settings`: `analytics.enabled` null, `analytics.consentMode` null, `analytics.visitIdMode` null (`00041:392-424`).
  - `account_access_mail_settings`: `senderName` null and `adminContact` null (`00041:427-470`; `project_admin_contact` answers NULL with no valid `admin.email` in the settings, `00041:338-347`), `locales` null (`00042_per_project_locales.sql:201-209`, `to_jsonb(pr.locales)` of a NULL list).
- Any other added key, or a changed value of a key present before, is `UNLISTED`.

## A11 Data statements of `00038`–`00046` on pre-existing rows

- **Observables:** `project.json`, `deployment-settings.json`, `app-settings.json`, `storage-config.txt`, `auth-users.tsv`, `row-counts.txt`.
- **Expected after:** **no change.** Reading the nine migrations, none issues a top-level `UPDATE`, `INSERT` or `DELETE` of a pre-existing row (their `WHAT IT LEAVES` headers: "Every existing row", `00038:8`; "No stored row is rewritten", `00045:6`). The only effect on existing rows is the column additions of A9, which fill their defaults and fire no trigger (`updated_at` unchanged). So v2.21's columns, the settings row, the storage value hashes, the users' columns and every project-scoped row count must be equal; a difference in these files is `UNLISTED`.

## A12 Attributes the tip's HTML root adds

- **Observables:** `http.tsv` columns `data_default_locale`, `data_locales` on every page row.
- **Expected after:** `data-default-locale` = `en` and `data-locales` = the offered list (every supported locale, comma-joined as the tip renders it) on every page that renders the HTML root; absent (empty) before. `lang` and `data-project-id` (already at the base: base `hooks.server.ts:120`) are unchanged.
- **Source:** `git diff 1fe3f8ec2 HEAD -- apps/frontend/src/app.html` (`<html lang="%lang%" data-default-locale="%defaultLocale%" data-locales="%locales%">`); tip `apps/frontend/src/hooks.server.ts:121-135` (`renderHtmlRoot`).

## A13 Migrations 37 → 46

- **Observables:** `migrations.txt`.
- **Expected after:** the 37 versions of before, then exactly `00038`–`00046` (nine lines added, none removed or changed).
- **Source:** `git diff --stat 1fe3f8ec2 HEAD -- apps/supabase/supabase/migrations` (nine added files, none changed).

## A14 `support-notify` absent before, present after

- **Observables:** `functions.tsv` row `support-notify`.
- **Expected after:** before, the edge runtime's not-found answer for a function the served tree does not have (its status recorded, not necessarily 404; Revision 2); after, the function's own refusal of an unauthenticated call (`401`). This shows the served functions are the starting checkout's (W7).
- **Source:** `apps/supabase/supabase/functions/support-notify/` (new at the tip), `apps/supabase/supabase/config.toml` `[functions.support-notify]` `verify_jwt = false`.
