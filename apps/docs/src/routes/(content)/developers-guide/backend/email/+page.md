# Email

Four Edge Functions send email, and Supabase Auth sends none:

| Email                                             | Sent by                                                                                                                                                                                                                         |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The sign-in link                                  | the `account-access` Edge Function's `request-link` operation, over SMTP                                                                                                                                                        |
| The recovery link                                 | the `account-access` Edge Function's `request-recovery` operation, over SMTP                                                                                                                                                    |
| The address-confirmation link                     | the `account-access` Edge Function's `confirm-address` operation, over SMTP, for an account an identity provider created; see [Bank authentication](/developers-guide/contestant-app/bank-authentication#the-confirmation-mail) |
| A sign-in or recovery link an administrator sends | the `contestant-admin` Edge Function's `send-link` operation, over SMTP; see [The links the administrators send](#the-links-the-administrators-send)                                                                            |
| The address-change notice                         | the `contestant-admin` Edge Function's `change-address` operation, over SMTP; see [The address-change notice](#the-address-change-notice)                                                                                       |
| The decision notice                               | the `contestant-admin` Edge Function's `notify` operation, over SMTP; see [The decision notice](#the-decision-notice)                                                                                                           |
| The announcement | the `contestant-admin` Edge Function's `announce` operation, over SMTP; see [The announcement](#the-announcement) |
| A mass mail | the `mass-mail` Edge Function, which the database calls for each batch, over SMTP; see [Mass mail](#mass-mail) |
| Templated messages to a list of users             | the `send-email` Edge Function, over SMTP                                                                                                                                                                                       |
| The support notice                                | the `support-notify` Edge Function, which the database calls for each new support ticket, over SMTP; see [The support notice](#the-support-notice)                                                                              |

Creating an invitation sends nothing. A link is mailed when somebody asks for one, and only to an address the database returns for the request; see [Invitation](/developers-guide/contestant-app/invitation#asking-for-a-sign-in-link).

## Sender and reply-to

Every mail of the four functions, account mail, bulk mail and support notices alike, is sent as the project it is sent for, except the one the deployment sends itself, for [a recovery that names no project](#a-recovery-that-names-no-project):

- **From** is the deployment's one sending address, the bare address of `SMTP_FROM`, under the project's display name `mail.senderName` when the project has set a valid one (see [App settings](/developers-guide/configuration/app-settings)). Without a display name the mail is sent from `SMTP_FROM` as written.
- **Reply-To** is the project's explicit contact, `admin.email` in its settings, when it is set; else the function variable `MAIL_REPLY_TO`, the deployment's default contact, which a deployment sets to its static `admin.email`; else the mail has no Reply-To and replies go to the sending address. The support notice is the exception: its Reply-To is the reporter's address when it is verified, and otherwise it has none (see [The support notice](#the-support-notice)).
- **Never an administrator's own address.** An administrator who opts in to support-request notifications receives the support notices but is not a Reply-To of any mail: the database function that answers the contact reads no address of a user.

The functions read the display name and the contact through `account_access_mail_settings`, with the project's other mail settings. A failed read sends the mail as for a project with neither: from `SMTP_FROM` as written, with `MAIL_REPLY_TO` as its Reply-To when that is set. On a hosted deployment `MAIL_REPLY_TO` is written by the Supabase module from the Supabase root's input `mail_reply_to`; a root that leaves it unset, as every tracked root does, sends none, and there a project with no explicit contact sends no Reply-To; see [Deployment](/developers-guide/deployment#serving-several-projects-host-mode).

## Supabase Auth sends no mail

The auth service hands every mail it would send to a hook instead of sending it. `[auth.hook.send_email]` in `config.toml` names `public.send_email_hook` ([`301-auth-functions.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/schema/301-auth-functions.sql)), a function that takes the mail and sends none. Only `supabase_auth_admin` may execute it, because the event it receives holds an address and a token. The application's link mails, the sign-in, recovery and address-confirmation links, are sent by `account-access`, and the links an administrator sends by `contestant-admin`, each behind the database's checks, its limits and its own texts.

- **What the hook stops.** The auth service's own one-time-code, recovery, invitation and change-of-address mails. Nothing in the application asks the auth service itself to mail a one-time code, a recovery link, an invitation, a reauthentication or a change of address, and a test that needs a mail gets it through the Edge Function.
- **What it does not change.** What the auth service's endpoints answer; see [Known residuals](/developers-guide/backend/authentication#known-residuals).
- **A change of address** asked through the auth service gets no confirmation mail, so a user cannot complete one.
- **Confirmation.** `[auth.email]` sets `enable_confirmations = true` and `[auth]` sets `enable_signup = false`, so an address is confirmed only by a mailed link, or by the service role when it creates the user; see [Who can create an account](/developers-guide/backend/authentication#who-can-create-an-account).
- **A hosted project** gets the hook from Terraform: the Supabase module writes `hook_send_email_enabled` and `hook_send_email_uri`, the hook on and pointed at `public.send_email_hook`, while the root's `enable_send_email_hook` is `true`; see [Auth settings of a hosted project](/developers-guide/deployment#auth-settings-of-a-hosted-project).

## The sign-in link

[`account-access`](/developers-guide/backend/edge-functions#account-access) mails one message, the sign-in link, when its `request-link` operation finds an address the database lets it mail.

- **Text.** The function ships the subject and body in five parts (the subject, the sentence before the link, the link's label, the sentences that say the link works once, that only the newest link works and where to ask for a new one, and the sentence for a recipient who did not ask), in seven locales (`da`, `en`, `et`, `fi`, `fr`, `lb` and `sv`), in [`mailTemplates.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/functions/_shared/mailTemplates.ts). The request's `locale` picks one when the project offers it (see [Supported locales](/developers-guide/localization/supported-locales)); a missing or other value gives the project's default locale, and `en` when that is none of the seven. The caller supplies no text, subject or sender.
- **App name.** Every subject, except that of [a recovery that names no project](#a-recovery-that-names-no-project), starts with the project's app name, `{appName}: <subject>` (French puts a space before the colon, `{appName} : <subject>`): the project's `translationOverrides['dynamic.appName']` in the mail's locale when it is set, else the name the frontend's message catalogue gives `dynamic.appName` in that locale (for example `Election Compass: Sign-in link`).
- **Overrides.** A project may replace any sentence of the six link mails through its stored `translationOverrides`, under the 30 keys `accountAccess.<mail>.<part>`, `<mail>` one of `signIn`, `recovery`, `addressConfirmation`, `adminSignIn`, `adminRecovery` and `announcement` and `<part>` one of `subject`, `intro`, `linkLabel`, `once` and `ignore`, each a localized string. The two notices take overrides in the same way, under `accountAccess.addressChangeNotice.<part>` (`subject`, `body`, `unexpected`) and `accountAccess.requestOutcomeNotice.<part>` (see [The decision notice](#the-decision-notice)). An override is used only in its own locale, `{appName}` in it is replaced by the app name, and it enters the text part as written and the HTML part escaped; the link is never taken from a sentence. A subject override and the app name must be one line, at most 200 and 100 characters after trimming, and any other sentence at most 1000; a value that breaks its rule is ignored for the shipped sentence. The function reads them through `account_access_mail_settings`, a database function only the service role may call; a failed read sends the shipped texts.
- **Link.** The message holds one link, `<origin>/<locale>/auth/confirm?token_hash=…&type=magiclink`, which opens the confirm page; the token is verified only when Continue is pressed there. The type is `magiclink` for a first-time and for a returning user alike. Its origin is the project's, as [The served project](/developers-guide/backend/edge-functions#the-served-project) describes: `SITE_URL`'s in single mode, the project's verified primary host in host mode, and never a header of the request. A later link for the same address stops an earlier unopened one from working.
- **Limit.** A sign-in mail and a recovery mail take the same slots of the address; see [Limits](/developers-guide/contestant-app/invitation#limits).
- **Branding.** The HTML part of the sign-in and recovery mails carries the project's branding; the text part never changes. See [Branded mail](#branded-mail).

## The recovery link

The `request-recovery` operation of `account-access` mails one of two messages, or none, as the database function `recovery_link_request` decides for the address:

- **An account that holds a grant reaching the project** is sent the recovery mail: a project grant on the project, an entity grant on one of its entities, any global grant, or an account grant on the project's account, whatever its role. Its link is `<origin>/<locale>/auth/confirm?token_hash=…&type=recovery`, on the project's origin, or for an Admin App request on the Admin App's, minted for the existing account; no user is created. Whether the account has a password is not asked: opening the link stores none, and the page it leads to sets one.
- **An address with an open invitation whose registration mode is allowed, and no account,** is sent the sign-in mail, because it has no password to recover. The function does for it what a sign-in request does, and creates the user without a password.
- **Any other address** is sent nothing, and the caller's answer is the same.

The recovery mail is fixed in [`mailTemplates.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/functions/_shared/mailTemplates.ts) in the same seven locales and the same five parts as the sign-in mail. Each locale's text names the control that asks for a new link by the label its message catalogue gives `common.account.forgotPassword`; `mailTemplates.test.ts` reads that label from the seven catalogues. A recovery link and a sign-in link share one slot per address, so a later link of either kind stops an earlier unopened one of either kind, and both mails say that only the newest link works.

- **SMTP.** The function reads the same SMTP variables as `send-email`, described below, and sends as [Sender and reply-to](#sender-and-reply-to) describes.

### A recovery that names no project

A recovery asked on the central host in host mode names no project and is mailed as the deployment: in the shipped texts, in the request's locale or else `en`, under the shipped app name, from `SMTP_FROM` as written, with `MAIL_REPLY_TO` as its Reply-To when that is set. See [Serving several projects](/developers-guide/deployment#serving-several-projects-host-mode) for who is mailed which link.

## Branded mail

The sign-in and recovery mails, those `account-access` sends and those an administrator sends through `contestant-admin`, take the project's light branding from its stored customization, which `account_access_mail_settings` answers beside the overrides as `branding: { lightTheme, lightLogoPath }`: the light theme inputs and the light publisher logo's path. The function builds the HTML in [`_shared/mailBranding.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/functions/_shared/mailBranding.ts), with inline styles only.

- **Logo.** A light publisher logo that is a raster image (`png`, `jpg`, `jpeg` or `webp`) stored at `<project>/project/branding/<uuid>.<ext>` heads the mail, at most 48 pixels high and 240 wide, by its public URL, `<ASSETS_URL>/storage/v1/object/public/public-assets/<path>`, with the app name in the mail's locale as its `alt`. Several mail clients do not show a linked SVG image, so an SVG logo, a missing one or a path of any other shape gives the app name as a bold line in its place.
- **Button.** When the light `primary` is a six-digit hex colour, the link is a button in that colour. Its text is the light `primary-content` override when that is a six-digit hex colour, and otherwise black or white, whichever contrasts more with the primary: the colour the application derives for `primary-content`, which `mailBranding.test.ts` holds equal to the application's `evaluateTheme`. When the two reach less than 4.5:1, the mail has the plain link instead.
- **Unbranded.** A project with neither a valid primary nor a raster logo gets the HTML it got before the branding existed, unchanged.
- **Plain mails.** The address-confirmation mail and the two notices are never branded.
- **Checks.** The stored theme and path can be written by anyone who may edit the project's settings, so each colour must be a six-digit hex and the path must have the shape above before either enters the markup, and every value is HTML-escaped.

`ASSETS_URL` has no fallback: it must be a bare `http` or `https` origin, the browser-facing address of the Supabase API (locally `http://127.0.0.1:54321`, the frontend's `PUBLIC_SUPABASE_URL`; hosted, `https://<ref>.supabase.co`). It is not `SUPABASE_URL`, which inside the Edge runtime is an internal gateway address a mail client cannot reach. Without a valid value the mails go out without the logo, with the app name as a bold line in its place when the mail has a button, and the log of the function that sends them holds a line whose `msg` is `ASSETS_URL is not set to a bare http or https origin; mails carry no logo` and whose `variable` is `ASSETS_URL`, under the `fn` of that function. One `ASSETS_URL` serves every project of a deployment. The Admin App recovery that `account-access` serves as the deployment, for a request that names no project, carries no branding.

## The links the administrators send

From the Admin App's contestant list or a contestant's page, an administrator can mail a contestant's account or invitation a link through [`contestant-admin`](/developers-guide/backend/edge-functions#contestant-admin)'s `send-link` operation: to an account the recovery link or the sign-in link, whichever the administrator chose, and to an invitation the sign-in link. The link is of the kind `account-access` mails, and it takes the same slots of the address. The mail is not the self-service one, because the recipient asked for nothing: its sentences say that the election administrators sent the link, drop "you asked for" from the newest-link sentence, and tell a recipient who did not expect it to contact the administrators. They are fixed in [`mailTemplates.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/functions/_shared/mailTemplates.ts) in the same seven locales and five parts, and a project overrides them under `accountAccess.adminSignIn.<part>` and `accountAccess.adminRecovery.<part>`. The locale is the account's preferred locale, when it is one of the seven and the project offers it; else the project's default locale; else `en`. A `copy-link` request mails nothing.

## The address-change notice

When an administrator changes an account's address on the Admin App's contestant page, [`contestant-admin`](/developers-guide/backend/edge-functions#contestant-admin) mails one notice to the old address and one to the new, after the change has been made.

- **Text.** The notice says that the election administrators changed the account's sign-in address and that the new address signs in from now on, and tells a recipient who did not expect it to contact them. It names neither address, since both receive it, and carries no link. It is fixed in [`mailTemplates.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/functions/_shared/mailTemplates.ts) in the same seven locales as the other mails. A project overrides each sentence under `accountAccess.addressChangeNotice.<part>`, `<part>` one of `subject`, `body` and `unexpected`, by the rules of the link mails' overrides; `{appName}` is the one placeholder.
- **Locale.** The account's preferred locale, the language its mail is sent in, when it is one of the seven and the project offers it; else the project's default locale; else `en`.
- **Failure.** A notice that cannot be sent does not undo the change: the admin is told that the notice failed, and the new address signs in.
- **An address that changed only in case** gets one notice.

## The decision notice

When an administrator resolves a contestant's requests in the Admin App's [pending tasks](/developers-guide/admin-app#pending-tasks), the app then calls [`contestant-admin`](/developers-guide/backend/edge-functions#contestant-admin)'s `notify` operation with the resolution's batch id, and the function mails each contestant of the batch one notice covering every decision the batch made about them.

- **Text.** One paragraph per decision, in the order the database lists them: a requested party or alliance matched to an existing one, added, or not accepted; a party or alliance a nomination was linked to removed; a requested name change approved or not. A rejection or a removal is followed by the administrators' reason when they gave one. A closing sentence names the app. The requested name, the party's name and the reason enter the text part as written and the HTML part escaped; the party's name is written in the mail's locale, or, when no one locale fits the whole notice (**Locale** below), in the project's default locale, else any locale it has. The subject holds only the app name, so none of those values reaches a header. The notice carries no link and names no address. It is fixed in [`mailTemplates.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/functions/_shared/mailTemplates.ts) in the same seven locales as the other mails.
- **Overrides.** A project overrides each sentence under `accountAccess.requestOutcomeNotice.<part>`, `<part>` one of `subject`, `parentLinked`, `parentCreated`, `parentRejected`, `parentRemoved`, `nameApproved`, `nameRejected`, `reason` and `closing`, by the rules of the link mails' overrides. `{requested}`, `{party}` and `{reason}` are filled in the body sentences; in a subject override only `{appName}` is replaced and any other placeholder stays as written.
- **Recipients.** Every editor of the contestant, each address once. An address on the identity provider's placeholder domain, and a blank one, is left out, so an account an identity provider made that has not confirmed an address is not mailed.
- **Locale.** Each editor's preferred locale, the language their mail is sent in, when it is one of the seven and the project offers it; else the project's default locale; else `en`. The whole notice is in one language: when a party it names has no name in that locale, the notice is written in the project's default locale instead, if that is one of the seven and every party named has a name in it. If neither fits, it keeps the editor's locale.
- **Which decisions.** Only those the calling administrator made in that batch, and only those no mail has carried: the database function `admin_request_notice_claim`, which only the service role may call, marks them mailed as it hands them over. One call claims at most 25 contestants and answers `{ mailed, failed, more }`; the Admin App calls again while `more` is true.
- **Failure.** A notice that cannot be sent is counted in `failed` and not retried: its decisions stay marked as mailed, the resolution stands, and the contestant still sees each decision in the Contestant App. The Admin App reports that some mails were not sent.

## The announcement

An invitation is announced by nobody until an administrator does it. From the Admin App's [contestant list](/developers-guide/admin-app#inviting-contestants), an administrator mails the people invited to edit the selected contestants through [`contestant-admin`](/developers-guide/backend/edge-functions#contestant-admin)'s `announce` operation.

- **Text.** The mail names the app, says that its recipient is invited and where to ask for a sign-in link. Its link opens the Contestant App's page for that, carries no token and signs nobody in. It is written in the same seven locales and the same five parts as the sign-in mail, and overridden under `accountAccess.announcement.<part>`.
- **Recipients.** The addresses of the selected contestants' open invitations by email, each once, while the project allows the `email` registration mode for the contestant's type. A contestant with only a registration code, and an address on the identity provider's placeholder domain, are left out.
- **Locale.** The preferred locale of an account that has the address, when the project offers it; else the project's default locale; else `en`.
- **At most once.** The page gives each announcement an id, and the database function `admin_announcement_claim`, which only the service role may call, hands each address over once for it. One call claims at most 25 addresses and answers `{ mailed, failed, more }`; the Admin App calls again while `more` is true. A mail that cannot be sent is counted in `failed` and not retried under the same id. A new announcement mails everybody still invited again.

## Mass mail

An administrator who holds `project.edit_entities` writes a mail to many contestants on the Admin App's [Mass mail](/developers-guide/admin-app#mass-mail) page.

- **Recipients.** The accounts that edit the contestants of the group, and the addresses of their open invitations by email while the project allows the `email` registration mode for the type. Each address gets one mail, whatever number of contestants it edits. Administrators' own accounts and addresses on the identity provider's placeholder domain are left out.
- **Texts.** A subject and a plain-text body per locale; the project's default locale is needed. A web address in the text becomes a link in the HTML part.
- **Variables.** `{{candidate.first_name}}`, `{{candidate.last_name}}`, `{{organization.name}}`, `{{nomination.election.name}}`, `{{nomination.constituency.name}}`, `{{account.email}}`, `{{app.name}}` and `{{app.url}}`; a mail to parties has no `candidate` variables. `{{account.email}}` is refused for a group that holds somebody without an account, and `{{app.url}}` gives such a person the page where a sign-in link is asked for. A person who lacks what a variable names gets no mail and is counted before the start.
- **Locale.** The person's preferred locale when the mail and every name it uses exist in it, else the project's default locale.
- **At most once.** The recipients are fixed when the administrator starts the sending, and a mail that may have been sent is never sent again.
- **The record.** One `mail.send` row per contestant in the history, without the address or the text. The recipients are stored with a hash of the address.
- **The daily limit.** `MASS_MAIL_DAILY_LIMIT`, 10000 unless the deployment sets another, is the most mails one project can send within 24 hours, mass mail, its test copies and `send-email` together. A mailing takes its whole count at the start; stopping it gives the unsent ones back. See [Environment variables](/developers-guide/configuration/environmental-variables#edge-functions).

## The support notice

When a [support ticket](/developers-guide/backend/authentication#support-tickets) is filed, the database calls [`support-notify`](/developers-guide/backend/edge-functions#support-notify), which mails the project's recipients one notice each about it.

- **Recipients.** The project's administrators who opted in on the Admin App's Support page and still hold a direct admin grant on the project, with a confirmed address that is not on the identity provider's placeholder domain, followed by the project's explicit contact, `admin.email` in its settings; each address once, compared ignoring case. A project with neither is sent nothing, and its tickets wait in the Support page's queue marked as having no recipient; the deployment's static `admin.email` and `MAIL_REPLY_TO` are never recipients.
- **One recipient per message.** Each recipient gets a message of their own with that recipient alone in `To`, and no Cc or Bcc, so no recipient learns another's address.
- **Sender.** From the deployment's sending address under the project's display name, as [Sender and reply-to](#sender-and-reply-to) describes.
- **Reply-To.** The reporter's address only when the database marked it verified: a signed-in reporter typed their own confirmed account address. Otherwise the notice has no Reply-To, neither the project's contact nor `MAIL_REPLY_TO`, so a reply never goes to an address a stranger typed; an unverified address appears in the body only, marked as not verified.
- **Text.** The subject is the app name and the reference, `{appName}: Support request <reference>` in English, so nothing the reporter wrote reaches a header. The body says a new request was sent to the app, lists the ticket's details that are present (the reference, the category, the app it was filed from, the page's route id, the language, the build and the contestant it is about), the reply address marked verified or not verified or that there is none, the message as plain text (escaped in the HTML part, its line breaks kept), how many earlier requests wait without a notification when some do, and a link to the ticket in the Admin App, `<admin origin>/admin/<project id>/support?ticket=<ticket id>`, on the origin [The served project](/developers-guide/backend/edge-functions#the-served-project) gives. The texts are fixed in [`ticketNotice.ts`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/functions/support-notify/ticketNotice.ts) in the same seven locales as the other mails, and a project cannot override them; the category labels are the support form's own, the labels of the app, the page, the language and the build are the Support page's, and a contestant is named by its type and id.
- **Locale.** The project's default locale, whatever language the ticket was written in.
- **Once per support request, for at most ten an hour.** The database claims the sending for each support request once. Notices are sent for at most ten support requests per project per hour, whatever the number of recipients; a request beyond them is filed without a notice (`notify_state` `deferred`), and the next notice sent says how many earlier requests wait without one. A notice that no recipient's server accepted releases the ticket (`failed`); it is not sent again by itself.

## The `send-email` function

[`send-email`](/developers-guide/backend/edge-functions#send-email) renders one message per recipient from templates the caller sends, and sends it over SMTP. The `resolve_email_variables` database function, in [`502-email-helpers.sql`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/schema/502-email-helpers.sql), returns each recipient's email address, preferred locale, the project's default locale and variables. Only the service role may call it, because it reads `auth.users`.

- A recipient is included only when they hold a grant in the project (on the project, on its account, or on an entity in it); other user ids are skipped.
- The preferred locale comes from the user's `preferred_locale` metadata, which the Contestant App stores as the language a candidate uses. When none is stored, the stored value is not a locale code, or the project does not offer it, the project's default locale is used.
- Each mail is written in one language throughout, the template and the names in it alike. It is the recipient's preferred locale when the caller sent a template in it and every name the template uses exists in it, else the project's default locale for the whole mail. When the default locale lacks the template or a used name too, nothing is sent to that recipient: the result lists them with `status` `failed` and a fixed `error`, in a dry run too. So send a template in the project's default locale, and keep the constituency, election and organization names filled in in it.
- The variables come from the recipient's candidate or organization grant in the project. For a candidate with several nominations, one of them is used:

| Placeholder                          | Value                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------ |
| `{{ candidate.first_name }}`         | the candidate's first name                                                     |
| `{{ candidate.last_name }}`          | the candidate's last name                                                      |
| `{{ organization.name }}`            | the organization's name; for a candidate, the organization that nominated them |
| `{{ nomination.constituency.name }}` | the constituency of the candidate's nomination in the project                  |
| `{{ nomination.election.name }}`     | the election of the candidate's nomination in the project                      |

A candidate's name is the same in every language. A placeholder whose candidate, organization or nomination the recipient does not have, as for an administrator, is left in the message as written, and so is one the table does not list.

Each message states its language, as the `lang` of its HTML and in its `Content-Language` header.

`send-email`, `account-access`, `contestant-admin` and `support-notify` read their SMTP settings from the function environment (see [Edge Functions](/developers-guide/backend/edge-functions#configuration)):

| Variable                 | Use                                                          |
| ------------------------ | ------------------------------------------------------------ |
| `SMTP_HOST`, `SMTP_PORT` | the SMTP server; required                                    |
| `SMTP_FROM`              | the sender address of every message; required                |
| `MAIL_REPLY_TO`          | the Reply-To of a project with no explicit contact; optional |
| `SMTP_USER`, `SMTP_PASS` | the SMTP credentials; set both for any real SMTP server      |

The values in [`functions/.env.example`](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/supabase/supabase/functions/.env.example) point at the local email testing server and need no credentials:

```bash
SMTP_HOST=inbucket
SMTP_PORT=1025
SMTP_FROM=noreply@openvaa.org
```

Without `SMTP_USER` and `SMTP_PASS` a function also accepts a server certificate it cannot verify, which is meant only for the local testing server.

## Reading email locally

The local stack does not deliver email to real inboxes. Everything the functions send is caught by Mailpit, the email testing server configured in the `[local_smtp]` section of `config.toml`. Read it in Mailpit's web interface at [http://127.0.0.1:54324](http://127.0.0.1:54324) while the stack is running.
