/**
 * Counts the mails a project sends, in the database, where the count outlives the logs.
 *
 * SHARED. The module lives in `functions/_shared/`, the directory for modules more than one function uses. It takes its client from the caller and imports types alone, so vitest reads it too.
 */

import type { SupabaseClient } from './clients.ts';
import type { CountMail } from './failureDetail.ts';

/**
 * The counter of the mails sent for one project, or for the deployment.
 *
 * @param client - A client holding the secret key
 * @param projectId - The served project, or null for a mail of the deployment
 * @returns A counter that rejects when the database did not count the mail
 */
export function mailCounter(client: Pick<SupabaseClient, 'rpc'>, projectId: string | null): CountMail {
  return async (mail, outcome) => {
    const { error } = await client.rpc('count_mail', {
      p_project_id: projectId,
      p_mail: mail,
      p_sent: outcome === 'sent'
    });
    if (error) throw error;
  };
}
