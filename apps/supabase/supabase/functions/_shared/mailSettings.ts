/**
 * The one read of a project's mail settings, for every function that sends mail.
 *
 * SHARED. Kept apart from `mailTemplates.ts`, which the frontend's translation-review scripts typecheck: this module names the Supabase client type, and through it the Deno-only `clients.ts`.
 */

import { parseMailSettings } from './mailTemplates.ts';
import type { SupabaseClient } from './clients.ts';
import type { MailSettings } from './mailTemplates.ts';

/**
 * Read a project's mail settings through `public.account_access_mail_settings`.
 *
 * @param client - A client allowed to call the function, the service-role client in every caller
 * @param projectId - The project whose settings are read
 * @returns The settings, as {@link parseMailSettings} reads the answer
 * @throws The client's error when the call fails
 */
export async function fetchMailSettings(client: Pick<SupabaseClient, 'rpc'>, projectId: string): Promise<MailSettings> {
  // The argument name is the SQL function's parameter name.
  const { data, error } = await client.rpc('account_access_mail_settings', { p_project_id: projectId });
  if (error) throw error;
  return parseMailSettings(data);
}
