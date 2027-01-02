# Phase 350: Security Notification Mails — Context

## What was found (akita-ship-wip 7b8e613d2)

- Supabase Auth makes these mails itself when `mailer_notifications_<kind>_enabled` is on, and hands each to the Send Email hook with `email_action_type` `password_changed_notification`, `email_changed_notification`, `mfa_factor_enrolled_notification` or `mfa_factor_unenrolled_notification` (also phone and identity kinds, not used here).
- `public.send_email_hook` (`301-auth-functions.sql`) returns `{}` for every event, so today nothing would be sent.
- Passwords are changed by `auth.updateUser` from the browser: there is no server path of ours to hook, so the hook is the only place that sees every change.
- The database already asks a function this way: `private.edge_function_request(name, body, timeout)` with `private.support_notify_enqueue` as the model, and `functions/_shared/platformCaller.ts` checks the key. `mailer.ts`, `mailTemplates.ts`, `mailBranding.ts` and `servedProject.ts` carry the sending.

## Shape

1. `send_email_hook` stays a no-op for every other kind. For the four kinds it calls `private.account_notice_enqueue(user_id, kind)`, which queues `{"user_id", "kind"}` for a new function `account-notice`. The hook must never fail a sign-in: the enqueue is wrapped so that an error is logged and swallowed.
2. `account-notice` (`verify_jwt = false`, platform key in constant time) reads the user's address and language with the secret key, picks the project by the rule below, and sends one mail. For an address change it mails the old address, which the hook's event carries; whether that can be read later from `auth.users` is the first thing plan 350-01 checks, and if not the old address is passed through a short-lived private table, not the request.
3. Texts for every supported locale in the function's templates; one `call` and one `mail` log line.
4. `hosted-settings.json`, `config.toml`, the module's test and the operations guide.

## Choices for the operator (defaults assumed)

- **Which events.** Default: password, address, factor added, factor removed. Not sign-in method linked or unlinked (no such feature) and not phone.
- **Whose name is on the mail.** Default: the project's sender and origin when every grant and invitation of the account is in one project; the deployment's otherwise, as Admin App recovery in host mode does.
- **A sixth mailing function or a branch of `account-access`.** Default: a new small function, because its caller is the database, like `support-notify`, and `account-access` answers the frontend.

## Tests

pgTAP for the enqueue and the hook's silence on other kinds; Deno tests for the function; one targeted browser test (change a password, read Mailpit). No full suite.

## Measured and built (2027-01-01)

Measured on the local stack (Auth v2.198.0, CLI 3.3.0) with the four `[auth.email.notification.*]` sections on:

- The hook receives `email_data.email_action_type` = `password_changed_notification`, `email_changed_notification`, `mfa_factor_enrolled_notification`, `mfa_factor_unenrolled_notification`; the account's id is `user.id`.
- `email_changed_notification` arrives after the second confirmation, with `email_data.old_email` set and `user.email` already the new address. `mfa_*` events carry `factor_type`.
- Auth reports only a signed-in user's own change. No event for: a password or address set through the admin API, a factor deleted through the admin API, a factor deleted in SQL. A password set on a recovery session is reported.
- So the administrator's "remove a factor" of Phase 354 must call `private.account_notice_enqueue` itself.

Built differently from plan 350-01 in two points, both because of the measurements:

- The request to the function carries `{notice_id}`, not `{user_id, kind}`: the notice is a row of `private.account_notices`, which also holds the old address (needed for a changed address, never sent over `pg_net`), gives a retry (job `openvaa-ask-for-account-notices`, every ten minutes, one day) and the cap of ten notices an hour for one account.
- A project the function does not serve is mailed as the deployment, not held back.

Migration 00113. Hosted settings: the four `mailer_notifications_*_enabled` keys; the provider's API client (cli/pkg v1.2.3) knows them, and also `security_sb_forwarded_for_enabled` and `security_captcha_*` for Phases 352 and 355.

Checks: pgTAP 6,616 (one file red once from the probe's own leftover mail count, green after removing it), schema equivalence EQUAL, functions' unit tests 2,691, infrastructure 1,209, hosted settings parity and its 138 tests, a password change on the local stack delivers the Finnish notice to Mailpit.

Not done here: plan 350-02's browser proof (none needed: no screen changed). The hosted apply and the function's deploy are the operator's.
