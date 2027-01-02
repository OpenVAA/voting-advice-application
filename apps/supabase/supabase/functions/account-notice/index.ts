/**
 * Account-notice Edge Function: mails an account's owner that its password was set or changed, or that its sign-in address or its two-step sign-in changed.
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
import { jsonAnswer } from '../_shared/cors.ts';
import { makeLog } from '../_shared/failureDetail.ts';
import { noticeDepsOf } from '../_shared/noticeDeps.ts';

const log = makeLog('account-notice');

Deno.serve(async (req: Request): Promise<Response> => {
  const { readBody, deps } = noticeDepsOf(req, {
    log,
    parameter: 'p_notice_id',
    claim: 'account_notice_claim',
    failed: 'account_notice_failed',
    sent: 'account_notice_sent'
  });
  const answer = await handleAccountNotice(readBody, deps);
  return jsonAnswer(answer.body, answer.status);
});
