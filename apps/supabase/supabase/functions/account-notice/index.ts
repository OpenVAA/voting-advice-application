/**
 * Account-notice Edge Function: mails an account's owner that its password, its sign-in address or its two-step sign-in changed.
 *
 * POST /functions/v1/account-notice with the body `{ "notice_id": <uuid> }`, called only by the database: the Send Email hook queues one request for each change Supabase Auth reports, and the job `openvaa-ask-for-account-notices` asks again for a notice not yet mailed. `verify_jwt` is false, and the function refuses every request that presents no service-role key.
 *
 * The flow and the answers are those of `accountNotice.ts`: one mail, with no link, to the account's address, or to the address before the change when the address changed, in the account's preferred locale. It is sent as the account's one project when the function serves it, and as the deployment otherwise.
 *
 * Every line the function writes is one JSON object, but for the `[api-keys]` line of `_shared/apiKeys.ts`, and no line carries an address.
 *
 * Environment variables: those of `support-notify`, read by the same shared modules; `MAIL_REPLY_TO`, when set, is the Reply-To of a mail whose project names no contact.
 */

import { handleAccountNotice } from './accountNotice.ts';
import { serviceRoleKeys } from '../_shared/apiKeys.ts';
import { secretClient } from '../_shared/clients.ts';
import { jsonAnswer } from '../_shared/cors.ts';
import { makeLog } from '../_shared/failureDetail.ts';
import { mailCounter } from '../_shared/mailCount.ts';
import { sendMail } from '../_shared/mailer.ts';
import { fetchMailSettings } from '../_shared/mailSettings.ts';
import { platformRequestOf } from '../_shared/platformCaller.ts';
import { servedProject } from '../_shared/servedProjectEnv.ts';

const log = makeLog('account-notice');

/** Call one of the notices' service-role functions, throwing what the database answered with. */
async function rpc(name: string, noticeId: string): Promise<unknown> {
  const { data, error } = await secretClient().rpc(name, { p_notice_id: noticeId });
  if (error) throw error;
  return data;
}

Deno.serve(async (req: Request): Promise<Response> => {
  const { readBody, presentedKeys } = platformRequestOf(req);
  const answer = await handleAccountNotice(readBody, {
    presentedKeys,
    serviceRoleKeys,
    claim: (noticeId) => rpc('account_notice_claim', noticeId),
    release: async (noticeId) => {
      await rpc('account_notice_failed', noticeId);
    },
    markSent: async (noticeId) => {
      await rpc('account_notice_sent', noticeId);
    },
    served: (projectId) => servedProject(projectId, secretClient()),
    mailSettings: (projectId) => fetchMailSettings(secretClient(), projectId),
    send: sendMail,
    countMail: (projectId) => mailCounter(secretClient(), projectId),
    log
  });
  return jsonAnswer(answer.body, answer.status);
});
