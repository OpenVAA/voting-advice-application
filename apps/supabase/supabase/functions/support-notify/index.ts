/**
 * Support-notify Edge Function: mails a project's opted-in admins and its explicit contact once about each new support ticket, for at most ten tickets an hour per project. A ticket beyond those ten is filed without a notice, and the next notice counts it.
 *
 * POST /functions/v1/support-notify with the body `{ "ticket_id": <uuid> }`, called only by the database: the `support_ticket_notify` trigger queues the request through `private.support_notify_enqueue` with the service-role key it keeps in `storage_config`. The function answers `{ status }`, one word of `NOTIFY_ANSWER_STATUSES` in `notify.ts`; no answer names a recipient. It never answers an anonymous caller: a request that presents no service-role key, as its `apikey` header or its Bearer token, is answered 401 before its body is read. It never mails an address the request carries: the recipients come from `public.support_ticket_claim_notification`, which the service role alone may call. The reporter's address adds no recipient: it is the Reply-To only when it is verified, and the body shows it marked as verified or not.
 *
 * The claim names the ticket's project; every line after it carries that project. A project `_shared/servedProjectEnv.ts` decides the function does not serve releases the claim, as does a send in which no mail was accepted, so the project's next ticket is free to send its own notice, which counts the tickets still waiting; the notice that failed is not sent again. Each recipient gets one mail with that recipient alone in `To`, in the project's default locale, sent from SMTP_FROM's address under the project's display name, with a link to the ticket on the Admin App's origin.
 *
 * Every line the function writes is one JSON object, but for the `[api-keys]` line of `_shared/apiKeys.ts`; each request writes one `call` line with its answer's status word as its operation, and each mail one `mail` line. No line carries an address, the ticket's message or its reference.
 *
 * Environment variables:
 * - PROJECT_RESOLUTION, PUBLIC_PROJECT_ID, ADMIN_ORIGIN, SITE_URL: the served-project decision and the origins, read by `_shared/servedProjectEnv.ts` as in the other mailing functions (an unusable value releases the claim and answers the internal error)
 * - SMTP_HOST, SMTP_PORT, SMTP_FROM: the mail transport and the sender (required; an unset value fails every mail, which releases the claim)
 * - SMTP_USER, SMTP_PASS: transport credentials (optional)
 * - MAIL_REPLY_TO: read by the shared mailer but never a notice's Reply-To, which is the reporter's verified address or none (optional)
 * - SUPABASE_URL: set by the platform
 * - SUPABASE_SECRET_KEYS and the legacy SUPABASE_SERVICE_ROLE_KEY: the keys a caller must present, read through `_shared/apiKeys.ts`
 * - FUNCTIONS_SECRET_KEY_NAME: the entry of the secret key dictionary the function uses (required; an unset value answers the internal error)
 */

import { handleNotify } from './notify.ts';
import { serviceRoleKeys } from '../_shared/apiKeys.ts';
import { secretClient } from '../_shared/clients.ts';
import { jsonAnswer } from '../_shared/cors.ts';
import { makeLog } from '../_shared/failureDetail.ts';
import { sendMail } from '../_shared/mailer.ts';
import { fetchMailSettings } from '../_shared/mailSettings.ts';
import { presentedKeysOf } from '../_shared/platformCaller.ts';
import { servedProject } from '../_shared/servedProjectEnv.ts';

/** The function's logger; `handleNotify` binds it to the ticket's project once the claim names it. */
const log = makeLog('support-notify');

/** Call one of the ticket's service-role functions, throwing what the database answered with. */
async function rpc(name: string, ticketId: string): Promise<unknown> {
  const { data, error } = await secretClient().rpc(name, { p_ticket_id: ticketId });
  if (error) throw error;
  return data;
}

Deno.serve(async (req: Request): Promise<Response> => {
  const answer = await handleNotify(
    async () => {
      if (req.method !== 'POST') throw new Error('not a POST');
      return await req.json();
    },
    {
      presentedKeys: presentedKeysOf({
        apikey: req.headers.get('apikey'),
        authorization: req.headers.get('Authorization')
      }),
      serviceRoleKeys,
      claim: (ticketId) => rpc('support_ticket_claim_notification', ticketId),
      release: async (ticketId) => {
        await rpc('support_ticket_notification_failed', ticketId);
      },
      markSent: async (ticketId) => {
        await rpc('support_ticket_notification_sent', ticketId);
      },
      served: (projectId) => servedProject(projectId, secretClient()),
      mailSettings: (projectId) => fetchMailSettings(secretClient(), projectId),
      send: sendMail,
      log
    }
  );
  return jsonAnswer(answer.body, answer.status);
});
