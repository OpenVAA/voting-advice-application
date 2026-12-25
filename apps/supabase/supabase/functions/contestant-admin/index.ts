/**
 * Contestant-admin Edge Function: the one privileged path the Admin App uses for contestant accounts, the auth users and the private identity values.
 *
 * POST /functions/v1/contestant-admin, JSON in and out, with the caller's own access token in `Authorization`. The body is one of the operations of `contract.ts`: `list`, `matches`, `account`, `reveal`, `change-address`, `send-link`, `copy-link`, `notify`, `announce`, `mailing-preview`, `mailing-test` and `mailing-start`. Every operation carries `operation` and `project_id`, and every one but `notify` and those of a mailing an `entity_type`; `notify` is `{ operation, project_id, batch_id }` and mails the outcomes of the caller's own resolution batch that no mail has carried yet. `announce` is `{ operation, project_id, entity_type, request_id, entity_ids }` and hands `mass-mail` a mail that tells the invited people of those contestants where to ask for a sign-in link; it is made once per request id. The operations of a mailing name a saved draft as `mailing_id`: the preview answers whom it goes to now and one recipient's copy, the test mails that copy to the caller, and the start hands it to `mass-mail`. A request is answered `{ ok: true, result }` or `{ ok: false, refused }` with status 200, or a fixed error: 400 `bad-request`, 401 `unauthenticated`, 403 `forbidden`, 405 `method-not-allowed`, 500 `internal`.
 *
 * Every link this function mails or returns is a Contestant App link and starts with the served project's origin (single mode: SITE_URL's; host mode: its primary host under SITE_URL's scheme and port). Every mail is sent from SMTP_FROM's address under the project's display name, when it has one, with the project's explicit contact, else MAIL_REPLY_TO, as its Reply-To. Every line the function writes is one JSON object, but for the `[api-keys]` line of `_shared/apiKeys.ts`; every JSON line of a served request carries its project, each served request writes one `call` line and each send one `mail` line.
 *
 * The handler is `handler.ts`; this entry point only serves it. The gateway verifies the caller's token before the function runs (`verify_jwt` at its default).
 *
 * Environment variables:
 * - PROJECT_RESOLUTION, PUBLIC_PROJECT_ID, ADMIN_ORIGIN, SITE_URL: read by the served-project decision (`_shared/servedProjectEnv.ts`); a mode it cannot read, or an unset SITE_URL, answers every authorised request with the internal error
 * - ASSETS_URL: the browser-facing origin of the Supabase API, from which a mail client fetches the project's logo (with an unset value, or one that is not a bare http(s) origin, the sign-in and recovery mails carry no logo, and a log line names the variable)
 * - SMTP_HOST, SMTP_PORT, SMTP_FROM: the mail transport and the sender (required to mail); SMTP_USER, SMTP_PASS optional
 * - MAIL_REPLY_TO: the deployment's default contact (optional)
 * - IDENTITY_MATCH_MASK: how identifiers are masked (optional; an unset or malformed value is the default mask)
 * - DAILY_MAIL_ALLOWANCE: the mails a project can send to many in 24 hours (optional; 10000 when unset or malformed)
 * - SUPABASE_URL and the platform's key dictionaries, set by the platform and read through `_shared/clients.ts`
 */

import { handleRequest } from './handler.ts';

Deno.serve(handleRequest);
