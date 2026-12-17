import { log } from '@openvaa/app-shared';
import { createDataWriter } from '#lib/api/dataWriter.ts';
import type { BasicUserData } from '#lib/api/base/dataWriter.type.ts';
import type { AdapterSource } from '#lib/api/dataProvider.ts';

/**
 * The one member of the ancestor's data this helper reads.
 *
 * Typed `unknown`, `session` would let the pre-check `if (!parentData.session)` accept ANY truthy value as evidence of a session — a string, a number, `true`. Naming a member the ancestor's session data actually carries rejects those at the type level, and the member below is REQUIRED rather than optional precisely so that a truthy scalar cannot pass as evidence of a session. It is described structurally rather than imported, because `Session` comes from `@supabase/supabase-js`, which the adapter-boundary guard bans outside `src/lib/api/adapters/**`, and this helper has no business naming the auth vendor.
 *
 * NARROWED with its producers. The two ancestor server loads return a PROJECTION — `{ userId, expiresAt }` — rather than the whole `Session`, because everything a server load returns is serialised into the hydration payload, and the whole `Session` would put a refresh token into the document of every authenticated page. The type follows the payload: it names `userId`, which the payload carries, rather than a credential the payload does not have. The REQUIRED-member property holds — `{ session: true }` and `{ session: { expiresAt: 1 } }` are both still rejected, and `lib/server/auth/accountLoads.test.ts` asserts that at compile time.
 *
 * @example
 * ```ts
 * // Accepted — the shape `routes/admin/+layout.server.ts` and `routes/contestant/+layout.server.ts` return.
 * { session: { userId: 'a1b2', expiresAt: 1893456000 } }
 * { session: null }
 * // Rejected — a truthy value that is not evidence of a session.
 * { session: true }
 * ```
 */
type ParentSessionData = { session?: { userId: string } | null };

/**
 * A utility for getting the user data in a load or server function.
 *
 * ## Why it takes a client source rather than only a `fetch`
 *
 * With Supabase, auth is cookie-based, so no token parameter is needed — but the cookies must reach a client that will actually send the credential. `_getBasicUserData` reads `supabase.auth.getSession()`, so a writer configured from a bare `fetch` asks an ANONYMOUS client who the user is, gets no session, throws, and is caught into `undefined`. That shape can appear to work only when a shared module-scope writer has already been configured with a real client by some earlier request, which is contamination rather than correctness. So the helper names its client source, and there is no arm of `AdapterSource` without one — an endpoint passes `{ fetch, locals }`, a universal load passes `{ fetch, client }` from `await parent()`.
 *
 * The `parent`-based session pre-check short-circuits before any adapter work: it reads `page.data.session` supplied by an ancestor server load, so an unauthenticated caller never reaches Supabase at all.
 *
 * ## Why `parent` is a SECOND parameter and not a member of the first
 *
 * Riding on the source — `source: AdapterSource & { parent?: … }` — it would be handed with the whole object to `createDataWriter(source)` and on to `resolveAdapterConfig(source)`. That works only while `resolveAdapterConfig` reads known keys and ignores the rest, and the TYPE would say "this object is a client source" about something that also carries a loader function. Keeping them apart makes the boundary explicit and means a future `resolveAdapterConfig` that spreads its input cannot carry `parent` into an adapter config.
 * @param source - Where this request's client comes from. Nothing else.
 * @param options.parent - The ancestor data loader used for the session pre-check.
 * @returns BasicUserData or undefined if user data is not available.
 */
export async function getUserData(
  source: AdapterSource,
  options?: { parent?: () => Promise<ParentSessionData> }
): Promise<BasicUserData | undefined> {
  const parent = options?.parent;

  // If parent provided, check if session exists
  if (parent) {
    const parentData = await parent();
    if (!parentData.session) return undefined;
  }

  const dataWriter = createDataWriter(source);

  const userData = await dataWriter.getBasicUserData().catch((e) => {
    log.error(`Error fetching user data: ${e?.message ?? 'No error message'}`);
    return undefined;
  });

  return userData;
}
