import { CONTESTANT_EDITING, getContestantEditing, staticSettings } from '@openvaa/app-shared';
import { json } from '@sveltejs/kit';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { createDataWriter } from '#lib/api/dataWriter.ts';
import { COOKIE } from '#lib/cookies/index.ts';
import { handleIdentityProviderRegistration } from '#lib/server/contestant/identityProviderRegistration.ts';
import type { RequestEvent } from '@sveltejs/kit';

/**
 * The endpoint where a signed-in identity-provider account saves its party's names and the address it gives, asks for the address's link again, and clears the arrival marker. What each intent does, and what it never answers, is described in `#lib/server/contestant/identityProviderRegistration.ts`; this route only builds the request's effects.
 *
 * Every effect runs on this request's own client, so the writes are the signed-in user's own and row-level security decides them. The caller is the user `safeGetSession` verified.
 *
 * @returns A JSON `Response` whose body holds one result.
 */
export async function POST({ request, locals, cookies, fetch, url }: RequestEvent): Promise<Response> {
  const writer = createDataWriter({ fetch, locals });
  const { status, body } = await handleIdentityProviderRegistration(request, {
    origin: url.origin,
    defaultLocale: writer.defaultLocale,
    locale: locals.currentLocale,
    supportedLocales: staticSettings.supportedLocales.map(({ code }) => code),
    getVerifiedUser: async () => {
      const { session, user } = await locals.safeGetSession();
      return session && user ? { id: user.id } : null;
    },
    // Read through this request's own provider, as the protected layout reads it. A failed read rejects, and the endpoint answers `failed` rather than write past a lock it could not read.
    getAnswersLocked: async () =>
      getContestantEditing(await createDataProvider({ fetch, locals }).getAppSettings()) === CONTESTANT_EDITING.Locked,
    getBasicUserData: () => writer.getBasicUserData(),
    getUserEntities: () => writer.getUserEntities(),
    // The names are written over the version of the row read just before, so a write is refused only when the row changes between the two calls.
    updateEntityProperties: async (opts) => {
      const current = await writer.getEntityUserData({ type: opts.target.type, id: opts.target.id });
      if (!current) throw new Error('the organization could not be read before its names were written');
      return writer.updateEntityProperties({ ...opts, expectedVersion: current.version });
    },
    requestAddressConfirmation: (opts) => writer.requestAddressConfirmation(opts),
    deleteArrivalMarker: () => cookies.delete(COOKIE.identityProviderArrival, { path: '/' })
  });
  return json(body, { status });
}
