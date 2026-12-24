/**
 * The `send-email` Edge Function, called as a signed-in admin calls it: the publishable key as `apikey` and the admin's own access token as bearer.
 *
 * Nothing here logs or throws a token or a key. An error names the function and the status.
 */

import { supabasePublishableKey } from './supabasePublishableKey';
import { supabaseUrl } from './supabaseUrl';

/** What the function answered: its status and its JSON body, as received. */
export interface SendEmailAnswer {
  status: number;
  body: unknown;
}

/**
 * Ask for one bulk mail, and answer the status and the body with no interpretation, so a test can assert a refusal as well as a sending.
 *
 * @param accessToken - The admin's own access token.
 * @param params.projectId - The project the mail is sent for.
 * @param params.recipientUserIds - The user ids of the recipients.
 * @param params.templates - The mail's subject and body per locale.
 * @param params.dryRun - Whether to answer the mails without sending them. Not sent when absent.
 * @throws Error naming the status when the body is not JSON.
 */
export async function sendEmailAs(
  accessToken: string,
  {
    projectId,
    recipientUserIds,
    templates,
    dryRun
  }: {
    projectId: string;
    recipientUserIds: ReadonlyArray<string>;
    templates: Record<string, { subject: string; body: string }>;
    dryRun?: boolean;
  }
): Promise<SendEmailAnswer> {
  const response = await fetch(`${supabaseUrl()}/functions/v1/send-email`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
      apikey: supabasePublishableKey()
    },
    body: JSON.stringify({ templates, recipient_user_ids: recipientUserIds, project_id: projectId, dry_run: dryRun })
  });
  const text = await response.text();
  try {
    return { status: response.status, body: JSON.parse(text) };
  } catch {
    throw new Error(`send-email: status ${response.status} with a body that is not JSON`);
  }
}
