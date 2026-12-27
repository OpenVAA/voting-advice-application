import { prefixedHref } from '#lib/i18n/routing.ts';
import { ROUTE } from '#lib/routes/index.ts';

/**
 * The address of the page where a person invited to the Admin App asks for a sign-in link: the one the invitation mail holds. The locale is always named, since the page belongs to no project whose default could decide it.
 * @param origin - The Admin App's origin.
 * @param locale - The locale to show the page in.
 * @returns `<origin>/<locale>` followed by the page's path.
 */
export function adminSignInLinkUrl({ origin, locale }: { origin: string; locale: string }): string {
  return `${origin}${prefixedHref(ROUTE.AdminAppForgotPassword, locale)}`;
}
