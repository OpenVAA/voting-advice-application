import { CONTESTANT_EDITING, getContestantEditing } from '@openvaa/app-shared';
import { json } from '@sveltejs/kit';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { createDataWriter } from '#lib/api/dataWriter.ts';
import { COOKIE } from '#lib/cookies/index.ts';
import { getDefaultLocale, getProjectLocales } from '#lib/i18n/index.ts';
import { handleIdentityProviderRegistration } from '#lib/server/contestant/identityProviderRegistration.ts';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * The endpoint where a signed-in identity-provider account saves its party's names and the address it gives, asks for the address's link again, and clears the arrival marker. What each intent does, and what it never answers, is described in `#lib/server/contestant/identityProviderRegistration.ts`; this route only builds the request's effects, the project's offered locales among them.
 *
 * Every effect runs on this request's own client, so the writes are the signed-in user's own and row-level security decides them. The caller is the user `safeGetSession` verified.
 *
 * @returns A JSON `Response` whose body holds one result.
 */
export async function POST({ request, locals, cookies, fetch, url }: RequestEvent): Promise<Response> {
  const writer = createDataWriter({ fetch, locals });
  const { status, body } = await handleIdentityProviderRegistration(request, {
    origin: url.origin,
    defaultLocale: getDefaultLocale(),
    locale: locals.currentLocale,
    supportedLocales: [...getProjectLocales()],
    getVerifiedUser: async () => {
      const { session, user } = await locals.safeGetSession();
      return session && user ? { id: user.id } : null;
    },
    // Read through this request's own provider, as the protected layout reads it. A failed read rejects, and the endpoint answers `failed` rather than write past a lock it could not read.
    getAnswersLocked: async () =>
      getContestantEditing(await createDataProvider({ fetch, locals }).getAppSettings()) === CONTESTANT_EDITING.Locked,
    getBasicUserData: () => writer.getBasicUserData(),
    getUserEntities: () => writer.getUserEntities(),
    readOrganizationNames: async (id) => {
      const current = await writer.getEntityUserData({ type: 'organization', id });
      return current && { name: current.localizedNames?.name ?? null, version: current.version };
    },
    updateEntityProperties: (opts) => writer.updateEntityProperties(opts),
    requestAddressConfirmation: (opts) => writer.requestAddressConfirmation(opts),
    deleteArrivalMarker: () => cookies.delete(COOKIE.identityProviderArrival, { path: '/' })
  });
  return json(body, { status });
}
