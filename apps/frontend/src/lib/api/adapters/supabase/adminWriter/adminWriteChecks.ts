import { isPlaceholderAddress } from '#lib/contestant/utils/identityProviderAccount.ts';
import { isPoolLocale } from '#lib/i18n/index.ts';
import { isEmailLike } from '#lib/utils/email.ts';

/**
 * The offset of a page of a list.
 * @param page - The page, from 1; anything below is the first.
 * @param pageSize - The rows of one page.
 * @returns The offset.
 */
export function pageOffset(page: number, pageSize: number): number {
  return (Math.max(1, Math.trunc(page)) - 1) * pageSize;
}

/** A locale subset a method may send to `set_up_account`, `create_project` or `set_project_locales`: a default of the pool and, when a list is given, a non-empty list of pool locales without a repeat that holds the default. */
export function isValidLocaleSubset(locales: ReadonlyArray<string> | null, defaultLocale: string): boolean {
  if (!isPoolLocale(defaultLocale)) return false;
  if (locales === null) return true;
  return (
    locales.length > 0 &&
    new Set(locales).size === locales.length &&
    locales.every(isPoolLocale) &&
    locales.includes(defaultLocale)
  );
}

/** An address an invitation can go to: one that looks like an address, as `private.is_invitable_email` in the database requires, and not a bank-authenticated account's placeholder, as {@link isPlaceholderAddress} tells it. */
export function isInvitableAddress(address: string): boolean {
  return !isPlaceholderAddress(address) && isEmailLike(address);
}
