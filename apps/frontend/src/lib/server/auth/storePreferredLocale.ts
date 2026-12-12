import { log } from '@openvaa/app-shared';
import { isOfferedLocale } from '#lib/i18n/index.ts';
import type { DataWriter, WithUserSettings } from '#lib/api/base/dataWriter.type.ts';

/**
 * Store the locale the request is served in as the account's preferred locale, the locale the account's mail is sent in, so mail follows the language the user last used either app in.
 *
 * Nothing is written when the locale is not a supported one or already is the stored one. A failed write is logged and changes nothing else. The caller awaits it before its response starts, because the write rewrites the session cookie.
 *
 * Tested in `storePreferredLocale.test.ts`.
 * @param dataWriter - The request's own data writer.
 * @param user - The user-level data, whose `settings.preferredLocale` is the stored locale.
 * @param lang - The locale the request is served in.
 * @returns Once the locale is stored, or nothing needed storing, or the failure is logged.
 */
export async function storePreferredLocale(
  dataWriter: Pick<DataWriter, 'updateUserSettings'>,
  user: WithUserSettings,
  lang: string
): Promise<void> {
  if (!isOfferedLocale(lang) || user.settings.preferredLocale === lang) return;
  await dataWriter.updateUserSettings({ settings: { preferredLocale: lang } }).catch((e: Error | undefined) => {
    log.error(`Storing the preferred locale failed: ${e?.message ?? '-'}`, { err: e });
  });
}
