/**
 * The one read of a project's mail settings, and the one fallback when it fails, for every function that sends mail.
 *
 * SHARED. Kept apart from `mailTemplates.ts`, which the frontend's translation-review scripts typecheck: this module names the Supabase client type, and through it the Deno-only `clients.ts`.
 */

import { describeFailure, say } from './failureDetail.ts';
import { isPlainObject } from './guards.ts';
import { parseMailBranding } from './mailBranding.ts';
import { EMPTY_MAIL_SETTINGS, parseMailSettings } from './mailTemplates.ts';
import type { SupabaseClient } from './clients.ts';
import type { Log } from './failureDetail.ts';
import type { MailSettings } from './mailTemplates.ts';

/**
 * Read a project's mail settings through `public.account_access_mail_settings`.
 *
 * @param client - A client allowed to call the function, the service-role client in every caller
 * @param projectId - The project whose settings are read
 * @param assetsOrigin - The browser-facing origin a mailed logo's URL is built on. Given only by a caller whose mails are branded: `undefined` leaves the settings without a branding, and `null` gives the branding without its logo
 * @returns The settings, as {@link parseMailSettings} reads the answer, with the branding {@link parseMailBranding} reads when `assetsOrigin` is given
 * @throws The client's error when the call fails
 */
export async function fetchMailSettings(
  client: Pick<SupabaseClient, 'rpc'>,
  projectId: string,
  assetsOrigin?: string | null
): Promise<MailSettings> {
  // The argument name is the SQL function's parameter name.
  const { data, error } = await client.rpc('account_access_mail_settings', { p_project_id: projectId });
  if (error) throw error;
  const settings = parseMailSettings(data);
  if (assetsOrigin === undefined) return settings;
  const branding = parseMailBranding(isPlainObject(data) ? data.branding : null, { projectId, assetsOrigin });
  return { ...settings, branding };
}

/**
 * A project's mail settings, or the empty settings when they cannot be read: an unreadable customisation never stops a mail, which is then sent in the shipped texts as the deployment.
 *
 * @param deps - Whatever holds the logger
 * @param read - Reads the settings
 * @returns The settings read, or {@link EMPTY_MAIL_SETTINGS} after a line naming the failure. Never rejects.
 */
export async function mailSettingsOrEmpty(
  deps: { log: Log },
  read: () => Promise<MailSettings>
): Promise<MailSettings> {
  try {
    return await read();
  } catch (error) {
    say(deps, 'the mail settings could not be read; the defaults are used', describeFailure(error));
    return EMPTY_MAIL_SETTINGS;
  }
}
