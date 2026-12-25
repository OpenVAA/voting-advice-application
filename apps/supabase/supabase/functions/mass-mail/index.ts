/**
 * Mass-mail Edge Function: sends one batch of a mailing an administrator started.
 *
 * POST /functions/v1/mass-mail with the body `{ "mailing_id": <uuid> }`, called only by the database: `private.mailing_run` queues the request with the service-role key it keeps in `storage_config`, when a mailing starts, when a batch was recorded and recipients still wait, and when an administrator continues a stalled mailing, so a mailing goes on with no browser open. The function answers `{ status }`, which nobody reads. A request that presents no service-role key, as its `apikey` header or its Bearer token, is answered 401 before its body is read, and no request can name an address or a text: both come from `public.mailing_claim`, which the service role alone may call.
 *
 * Each mail has one recipient, in the recipient's own language or the project's default, and is sent from SMTP_FROM's address under the project's display name, with the project's explicit contact, else MAIL_REPLY_TO, as its Reply-To. Nobody is sent a second copy: a claimed recipient goes back only when the function does not serve the project, or cannot decide whether it does or read the project's mail settings, before any mail is tried.
 *
 * Every line the function writes is one JSON object, but for the `[api-keys]` line of `_shared/apiKeys.ts`; each request writes one `call` line with its answer's status word as its operation, and each mail one `mail` line. No line carries an address or a text.
 *
 * Environment variables:
 * - PROJECT_RESOLUTION, PUBLIC_PROJECT_ID, ADMIN_ORIGIN, SITE_URL: the served-project decision and the origin of `app.url`, read by `_shared/servedProjectEnv.ts` as in the other mailing functions
 * - SMTP_HOST, SMTP_PORT, SMTP_FROM: the mail transport and the sender (required; with one unset nothing is claimed)
 * - SMTP_USER, SMTP_PASS: transport credentials (optional)
 * - MAIL_REPLY_TO: the deployment's default contact (optional)
 * - SUPABASE_URL: set by the platform
 * - SUPABASE_SECRET_KEYS and the legacy SUPABASE_SERVICE_ROLE_KEY: the keys a caller must present, read through `_shared/apiKeys.ts`
 * - FUNCTIONS_SECRET_KEY_NAME: the entry of the secret key dictionary the function uses (required; an unset value answers the internal error)
 */

import { handleMassSend } from './massSend.ts';
import { serviceRoleKeys } from '../_shared/apiKeys.ts';
import { secretClient } from '../_shared/clients.ts';
import { jsonAnswer } from '../_shared/cors.ts';
import { makeLog } from '../_shared/failureDetail.ts';
import { mailCounter } from '../_shared/mailCount.ts';
import { sendMail, verifyTransport } from '../_shared/mailer.ts';
import { fetchMailSettings } from '../_shared/mailSettings.ts';
import { platformRequestOf } from '../_shared/platformCaller.ts';
import { servedProject } from '../_shared/servedProjectEnv.ts';

/** The function's logger; `handleMassSend` binds it to the mailing's project once the claim names it. */
const log = makeLog('mass-mail');

/** Call one of the mailing's service-role functions, throwing what the database answered with. */
async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await secretClient().rpc(name, args);
  if (error) throw error;
  return data;
}

Deno.serve(async (req: Request): Promise<Response> => {
  const { readBody, presentedKeys } = platformRequestOf(req);
  const answer = await handleMassSend(readBody, {
    presentedKeys,
    serviceRoleKeys,
    claim: (mailingId, limit) => rpc('mailing_claim', { p_mailing_id: mailingId, p_limit: limit }),
    record: async (mailingId, outcomes, goOn) => {
      await rpc('mailing_record', { p_mailing_id: mailingId, p_outcomes: outcomes, p_continue: goOn });
    },
    served: (projectId) => servedProject(projectId, secretClient()),
    mailSettings: (projectId) => fetchMailSettings(secretClient(), projectId),
    reachable: verifyTransport,
    send: sendMail,
    wait: (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
    countMail: (projectId) => mailCounter(secretClient(), projectId),
    log
  });
  return jsonAnswer(answer.body, answer.status);
});
