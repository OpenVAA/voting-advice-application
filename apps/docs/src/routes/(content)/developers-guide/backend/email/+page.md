# Email

Two Edge Functions send email, and Supabase Auth sends none:

| Email                                 | Sent by                                                                                                                                                                                                                         |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The sign-in link                      | the `account-access` Edge Function's `request-link` operation, over SMTP                                                                                                                                                        |
| The recovery link                     | the `account-access` Edge Function's `request-recovery` operation, over SMTP                                                                                                                                                    |
| The address-confirmation link         | the `account-access` Edge Function's `confirm-address` operation, over SMTP, for an account an identity provider created; see [Bank authentication](/developers-guide/contestant-app/bank-authentication#the-confirmation-mail) |
| Templated messages to a list of users | the `send-email` Edge Function, over SMTP                                                                                                                                                                                       |

Creating an invitation sends nothing. A link is mailed when somebody asks for one, and only to an address the database returns for the request; see [Invitation](/developers-guide/contestant-app/invitation#asking-for-a-sign-in-link).

## Supabase Auth sends no mail

The auth service hands every mail it would send to a hook instead of sending it. `[auth.hook.send_email]` in `config.toml` names `public.send_email_hook` ([`301-auth-functions.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/schema/301-auth-functions.sql)), a function that takes the mail and sends none. Only `supabase_auth_admin` may execute it, because the event it receives holds an address and a token. The application's three mails, the sign-in, recovery and address-confirmation links, are sent by `account-access` alone, behind the database's checks, its limits and its own texts.

- **What the hook stops.** The auth service's own one-time-code, recovery, invitation and change-of-address mails. Nothing in the application asks the auth service itself to mail a one-time code, a recovery link, an invitation, a reauthentication or a change of address, and a test that needs a mail gets it through the Edge Function.
- **What it does not change.** What the auth service's endpoints answer; see [Known residuals](/developers-guide/backend/authentication#known-residuals).
- **A change of address** asked through the auth service gets no confirmation mail, so a user cannot complete one.
- **Confirmation.** `[auth.email]` sets `enable_confirmations = true` and `[auth]` sets `enable_signup = false`, so an address is confirmed only by a mailed link, or by the service role when it creates the user; see [Who can create an account](/developers-guide/backend/authentication#who-can-create-an-account).
- **A hosted project** gets the hook from Terraform: the Supabase module writes `hook_send_email_enabled` and `hook_send_email_uri`, the hook on and pointed at `public.send_email_hook`, while the root's `enable_send_email_hook` is `true`; see [Auth settings of a hosted project](/developers-guide/deployment#auth-settings-of-a-hosted-project).

## The sign-in link

[`account-access`](/developers-guide/backend/edge-functions#account-access) mails one message, the sign-in link, when its `request-link` operation finds an address the database lets it mail.

- **Text.** The function ships the subject and body in five parts (the subject, the sentence before the link, the link's label, the sentences that say the link works once, that only the newest link works and where to ask for a new one, and the sentence for a recipient who did not ask), in seven locales (`da`, `en`, `et`, `fi`, `fr`, `lb` and `sv`), in [`mailTemplates.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/functions/_shared/mailTemplates.ts). The request's `locale` picks one; a missing or other value gives the project's default locale, and `en` when that is none of the seven. The caller supplies no text, subject or sender.
- **App name.** Every subject starts with the project's app name, `{appName}: <subject>`: the project's `translationOverrides['dynamic.appName']` in the mail's locale when it is set, else the name the frontend's message catalogue gives `dynamic.appName` in that locale (for example `Election Compass: Sign-in link`).
- **Overrides.** A project may replace any sentence of the three account-access mails through its stored `translationOverrides`, under the 15 keys `accountAccess.<mail>.<part>`, `<mail>` one of `signIn`, `recovery` and `addressConfirmation` and `<part>` one of `subject`, `intro`, `linkLabel`, `once` and `ignore`, each a localized string. An override is used only in its own locale, `{appName}` in it is replaced by the app name, and it enters the text part as written and the HTML part escaped; the link is never taken from a sentence. A subject override and the app name must be one line, at most 200 and 100 characters after trimming, and any other sentence at most 1000; a value that breaks its rule is ignored for the shipped sentence. The function reads them through `account_access_mail_settings`, a database function only the service role may call; a failed read sends the shipped texts.
- **Link.** The message holds one link, `<SITE_URL>/<locale>/auth/confirm?token_hash=…&type=magiclink`, which opens the confirm page; the token is verified only when Continue is pressed there. The type is `magiclink` for a first-time and for a returning user alike. Its origin is the function's `SITE_URL` and never a header of the request. A later link for the same address stops an earlier unopened one from working.
- **Limit.** A sign-in mail and a recovery mail take the same slots of the address; see [Limits](/developers-guide/contestant-app/invitation#limits).
- **Branding.** The HTML part of the sign-in and recovery mails carries the project's branding; the text part never changes. See [Branded mail](#branded-mail).

## The recovery link

The `request-recovery` operation of `account-access` mails one of two messages, or none, as the database function `recovery_link_request` decides for the address:

- **An account that holds a grant reaching the project** is sent the recovery mail: a project grant on the project, an entity grant on one of its entities, any global grant, or an account grant on the project's account, whatever its role. Its link is `<SITE_URL>/<locale>/auth/confirm?token_hash=…&type=recovery`, minted for the existing account; no user is created. Whether the account has a password is not asked: opening the link stores none, and the page it leads to sets one.
- **An address with an open invitation whose registration mode is allowed, and no account,** is sent the sign-in mail, because it has no password to recover. The function does for it what a sign-in request does, and creates the user without a password.
- **Any other address** is sent nothing, and the caller's answer is the same.

The recovery mail is fixed in [`mailTemplates.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/functions/_shared/mailTemplates.ts) in the same seven locales and the same five parts as the sign-in mail. Each locale's text names the control that asks for a new link by the label its message catalogue gives `common.account.forgotPassword`; `mailTemplates.test.ts` reads that label from the seven catalogues. A recovery link and a sign-in link share one slot per address, so a later link of either kind stops an earlier unopened one of either kind, and both mails say that only the newest link works.

- **SMTP.** The function reads the same SMTP variables as `send-email`, described below, and `SMTP_FROM` is the sender.

## Branded mail

The sign-in and recovery mails take the project's light branding from its stored customisation, which `account_access_mail_settings` answers beside the overrides as `branding: { theme, logo }`: the light theme inputs and the light publisher logo's path. The function builds the HTML in [`_shared/mailBranding.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/functions/_shared/mailBranding.ts), with inline styles only.

- **Logo.** A light publisher logo that is a raster image (`png`, `jpg`, `jpeg` or `webp`) stored at `<project>/project/branding/<uuid>.<ext>` heads the mail at a height of 48 pixels, by its public URL, `<PUBLIC_ASSETS_URL>/storage/v1/object/public/public-assets/<path>`, with the app name in the mail's locale as its `alt`. Several mail clients do not show a linked SVG image, so an SVG logo, a missing one or a path of any other shape gives the app name as a bold line in its place.
- **Button.** When the light `primary` is a six-digit hex colour, the link is a button in that colour. Its text is the light `primary-content` override when that is a six-digit hex colour, and otherwise black or white, whichever contrasts more with the primary: the colour the application derives for `primary-content`, which `mailBranding.test.ts` holds equal to `deriveTheme`. When the two reach less than 4.5:1, the mail has the plain link instead.
- **Unbranded.** A project with neither a valid primary nor a raster logo gets the HTML it got before the branding existed, unchanged.
- **Plain mails.** The address-confirmation mail and the two notices are never branded.
- **Checks.** The stored theme and path can be written by anyone who may edit the project's settings, so each colour must be a six-digit hex and the path must have the shape above before either enters the markup, and every value is HTML-escaped.

`PUBLIC_ASSETS_URL` is required and has no fallback: it must be a bare `http` or `https` origin, the browser-facing address of the Supabase API (locally `http://127.0.0.1:54321`, the frontend's `PUBLIC_SUPABASE_URL`; hosted, `https://<ref>.supabase.co`). It is not `SUPABASE_URL`, which inside the Edge runtime is an internal gateway address a mail client cannot reach. Without a valid value no sign-in or recovery link is issued, and the log holds `account-access: the link issue could not start; no link issued`.

## The address-change notice

When an administrator changes an account's address on the Admin App's contestant page, [`contestant-admin`](/developers-guide/backend/edge-functions#contestant-admin) mails one notice to the old address and one to the new, after the change has been made.

- **Text.** The notice says that the election administrators changed the account's sign-in address and that the new address signs in from now on, and tells a recipient who did not expect it to contact them. It names neither address, since both receive it, and carries no link. It is fixed in [`mailTemplates.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/functions/_shared/mailTemplates.ts) in the same seven locales as the other mails; a project overrides only its app name in the subject.
- **Locale.** The account's preferred locale, the language its mail is sent in; else the project's default locale; else `en`.
- **Failure.** A notice that cannot be sent does not undo the change: the admin is told that the notice failed, and the new address signs in.
- **An address that changed only in case** gets one notice.

## The `send-email` function

[`send-email`](/developers-guide/backend/edge-functions#send-email) renders one message per recipient from templates the caller sends, and sends it over SMTP. The `resolve_email_variables` database function, in [`502-email-helpers.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/schema/502-email-helpers.sql), returns each recipient's email address, preferred locale, the project's default locale and variables. Only the service role may call it, because it reads `auth.users`.

- A recipient is included only when they hold a grant in the project (on the project, on its account, or on an entity in it); other user ids are skipped.
- The preferred locale comes from the user's `preferred_locale` metadata, which the Contestant App stores as the language a candidate uses. When none is stored, or the stored value is not a locale code, the project's default locale is used. Localized names (constituency, election, organization) fall back to the project's default locale too.
- Each recipient is sent the template in their preferred locale when the caller sent one for it, else the template in the project's default locale when the caller sent one for that, else the first template the caller sent.
- The variables come from the recipient's candidate or organization grant. For a candidate with several nominations, one of them is used:

| Placeholder                          | Value                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------ |
| `{{ candidate.first_name }}`         | the candidate's first name                                                     |
| `{{ candidate.last_name }}`          | the candidate's last name                                                      |
| `{{ organization.name }}`            | the organization's name; for a candidate, the organization that nominated them |
| `{{ nomination.constituency.name }}` | the constituency of the candidate's nomination in the project                  |
| `{{ nomination.election.name }}`     | the election of the candidate's nomination in the project                      |

A placeholder with no value for a recipient is left in the message as written.

`send-email` and `account-access` read their SMTP settings from the function environment (see [Edge Functions](/developers-guide/backend/edge-functions#configuration)):

| Variable                 | Use                                                     |
| ------------------------ | ------------------------------------------------------- |
| `SMTP_HOST`, `SMTP_PORT` | the SMTP server; required                               |
| `SMTP_FROM`              | the sender address of every message; required           |
| `SMTP_USER`, `SMTP_PASS` | the SMTP credentials; set both for any real SMTP server |

The values in [`functions/.env.example`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/functions/.env.example) point at the local email testing server and need no credentials:

```bash
SMTP_HOST=inbucket
SMTP_PORT=1025
SMTP_FROM=noreply@openvaa.org
```

Without `SMTP_USER` and `SMTP_PASS` a function also accepts a server certificate it cannot verify, which is meant only for the local testing server.

## Reading email locally

The local stack does not deliver email to real inboxes. Everything it sends, from `send-email` and from `account-access`, is caught by Mailpit, the email testing server configured in the `[local_smtp]` section of `config.toml`. Read it in Mailpit's web interface at [http://127.0.0.1:54324](http://127.0.0.1:54324) while the stack is running.
