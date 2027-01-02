/**
 * Load the data for a signed-in user of the Contestant App (server-side). Five stages decide who the user is and what they may edit:
 *
 * 1. **Session.** A request without a session is led where the view controller says, the login page.
 * 2. **The admin's grants in this project.** For a session whose token holds a grant of `ADMIN_GRANTS` somewhere, the grants that reach this project are read once, before any user-level data. A read that fails is logged and the request continues as any user's would. On those grants:
 *    - **Acting as an entity.** When the route names an entity and `isActAs` says the user acts as it (an admin grant reaches the project and no editor grant names that entity), the load serves the admin, not the entity's own users. The user-level data is read as below, and a failed read signs the user out as below. The admin's own gates, `ADMIN_GATES`, are decided on it, and a needed one redirects to the entity's page in the Admin App, as does an entity type the project does not serve. Otherwise the load returns `{ gate: null, user, entities: [], actAs }`, where `actAs` names the entity and the lock that holds for its own users. The contestant's gates are never asked and the preferred locale is not stored: both belong to the entity's own users, not to the admin. Nothing of this is stored between requests: every request decides it again from its route and the grants.
 *    - **Admin-only, no entity.** A session whose grants open the Admin App and not this one, as `isAdminOnly` reads them, on a page that names no entity, is redirected to the Admin App's contestant list, so such a user never meets this app's gates or its empty entity list. A user who also edits a candidate or an organization here stays, on their own entities and on the app's root alike.
 * 3. **User-level data.** `getBasicUserData()`, which carries whether the user's account has a password, the state of its address, whether the identity's own party still has no name, and the user's terms-of-use acceptance for this project. When it cannot be read, or does not say as a boolean whether the account has a password, the user is signed out and redirected to the login page with `loginFailed`: a fact that was not read is neither "set" nor "not set". When the request's locale is one of the supported locales and differs from the preferred locale stored with the account, it is stored as the account's preferred locale, the locale the account's mail is sent in, before the gates so that a gated user is covered too; nothing is stored while the project's locales are not known, because the request's locale is then a guess; a failed store is logged and changes nothing else. The application settings and the account's second factor are read next, once each and together: a failed read of the settings is logged and answered with empty settings, which read as the shipped defaults, and one of the second factor is logged and leaves that fact unknown.
 * 4. **Gates.** `firstNeededGate` over `CONTESTANT_GATES` decides, on the user-level data and four facts of the request, whether the user must pass a gate. The four facts are whether the auth service refuses this session a new password until the account's second factor is given, read from the session and its verified user, whether the project asks its contestants for a second factor this session has not given, read from the database and asking for nothing while it is unknown, the identity provider's arrival marker, read from its cookie, and whether answers are locked, read from the settings. When a gate applies the load returns `{ gate, user, arrival }` and nothing below runs, so neither the entity list nor an entity is read for a gated user.
 * 5. **The entity list.** The entities the user edits are read and filtered once to the entity types the settings say the project serves. This is the one place an entity of a type the project does not serve is dropped. A failed list read, whether on a schema mismatch, a network error or a server error, is logged and answered with `entities: null`: nobody is signed out, the root page shows the read-failure view, and a request for an entity is sent to the root as one for an entity the list does not hold is. An empty list is answered with `entities: null` too while the second factor is unknown, because the database withholds the entities of a user who owes the factor. Whether the user has something to edit is decided by that list alone, never by the user's coarse role: the role summarises the grant shapes in the token for the app-entry gates, and the list is read from the database through the caller's own rights.
 *
 * The load returns one of three shapes: `{ gate, user, arrival }` for a gated user, with `secondFactor`, the account's second factor as the database answers it or `undefined` when it could not be read, for the second-factor gate, `{ gate: null, user, entities }` for a user past the gates, where `entities` is the list of the user's entities of the served types, or `null` when that list, or the reason it is empty, could not be read, and `{ gate: null, user, entities: [], actAs }` for an admin acting as an entity. None holds any part of the session. Which entity the user edits is read one level down, by the entity-level load, which awaits this one.
 *
 * The load reads the `entityType` and `entityId` route params, which decide whether an admin acts as an entity, and reads them for every user: reading them makes it rerun whenever the selected entity changes, including between the app root and an entity. Every decision made below it, the root's and the entity-level load's, is therefore made on a list read in the same request chain, so the two cannot disagree about what the user edits. It reads no other param, no `url` property tracked and no `route`, so a navigation between the pages of one entity does not rerun it. The arrival marker comes from a cookie, never from the URL, and a cookie read is not a dependency SvelteKit tracks.
 *
 * Acting as an entity is an app-entry decision, not the authorisation boundary: every read and write the admin makes runs on the admin's own rights, which the database decides.
 *
 * Every authenticated call runs on `event.locals.supabase`, the server client built over this request's session cookies.
 */

import { CONTESTANT_EDITING, getContestantEditing, getServedEntityTypes, log } from '@openvaa/app-shared';
import { error } from '@sveltejs/kit';
import { CONTESTANT_GATES } from '#contestant/gates/gates.ts';
import { ADMIN_GATES } from '#lib/admin/gates/adminGates.ts';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { createDataWriter } from '#lib/api/dataWriter.ts';
import { firstNeededGate } from '#lib/auth/gates/index.ts';
import { contestantLockOf, isActAs, isAdminOnly, readAdminProjectGrants } from '#lib/auth/index.ts';
import { passwordNeedsSecondFactor as needsSecondFactor } from '#lib/auth/passwordSecondFactor.ts';
import { follow } from '#lib/contestantFlow/index.ts';
import { COOKIE } from '#lib/cookies/index.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { storePreferredLocale } from '#lib/server/auth/storePreferredLocale.ts';
import { signOutToLogin } from '#lib/server/contestant/signOutToLogin.ts';
import { adminAppHost, redirectToAdminApp } from '#lib/server/project/appOrigins.ts';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { Cookies } from '@sveltejs/kit';
import type { IdentityProviderArrival } from '#contestant/gates/gates.ts';
import type { DPDataType } from '#lib/api/base/dataTypes.ts';
import type { SecondFactorState, UserEntity } from '#lib/api/base/dataWriter.type.ts';
import type { ActAsState } from '#lib/auth/index.ts';

export async function load(event) {
  const { cookies, fetch, locals, params } = event;
  // Read for every user, so that the load reruns when the selected entity changes; they decide whether an admin acts as an entity.
  const { entityType, entityId } = params;

  const lang = getLocale();

  // A writer this request alone holds, over the cookie-bearing client `hooks.server.ts` built for this request, so the authenticated calls below run on THIS user's session cookies and cannot be rebound by a concurrent request.
  const dataWriter = createDataWriter({ fetch, locals });

  // Stage 1: the session.
  const { session, user: account } = await locals.safeGetSession();
  if (!session) {
    follow({ signedIn: false }, { view: 'home' });
    return error(500, 'The view controller served a protected view without a session.');
  }

  const passwordNeedsSecondFactor = needsSecondFactor({ session, user: account });

  // Stage 2: the grants that reach this project, read only for a token that holds an admin grant somewhere, because the token lists the user's grants in every project.
  const projectGrants = await readAdminProjectGrants(
    session,
    () => dataWriter.getProjectGrants(),
    '[Contestant App protected layout]'
  );
  if (projectGrants && entityType && entityId && isActAs(projectGrants, entityType, entityId))
    return await actAsData(entityType, entityId);
  const adminOnly = projectGrants && isAdminOnly(projectGrants);
  if (adminOnly && follow({ signedIn: true, admin: { kind: 'only' } }, { view: 'home' })?.leaves)
    return redirectToAdminApp(303, adminAppHost(event), { route: 'AdminAppContestants', locale: lang });

  // Stage 3: the user-level data, which the gates are decided on with four facts of the request.
  const user = await readUser();
  if (!user) return await signOutToLogin(event, lang, 'loginFailed');

  // Awaited, because the write rewrites the session cookie and a cookie cannot be set once the response has started.
  if (locals.localesKnown) await storePreferredLocale(dataWriter, user, lang);

  // Read once and together, before the gates, which are decided on both; the entity list's served types come from the same settings. Neither read rejects.
  const [appSettings, secondFactor] = await Promise.all([readAppSettings(), readSecondFactor()]);

  // Stage 4: a gated user gets the gate, the user-level data and the arrival marker only.
  const arrival = arrivalOf(cookies);
  const answersLocked = getContestantEditing(appSettings) === CONTESTANT_EDITING.Locked;
  const gate = firstNeededGate(
    {
      user,
      passwordNeedsSecondFactor,
      arrival,
      answersLocked,
      secondFactorOwed: secondFactor?.contestantOwed === true
    },
    CONTESTANT_GATES
  );
  // The second-factor view alone needs to know whether there is a factor to ask for or one to set up.
  if (gate === 'secondFactor') return { gate, user, arrival, secondFactor };
  if (gate !== null) return { gate, user, arrival };

  // Stage 5: the entity list, filtered to the served types.
  const listed = await dataWriter.getUserEntities({ locale: lang }).catch((e) => {
    log.error(`Error listing the user's entities: ${e?.message ?? 'No error message'}`, { err: e });
    return undefined;
  });
  const servedTypes = getServedEntityTypes(appSettings);
  // The database lists no entity while the factor is owed, so an empty list says nothing when that fact is unknown.
  const emptyUnexplained = !secondFactor && listed?.length === 0;
  const entities: Array<UserEntity> | null =
    listed && !emptyUnexplained ? listed.filter((entity) => servedTypes.includes(entity.type)) : null;

  return {
    gate: null,
    user,
    entities
  };

  /**
   * The user-level data, or `undefined` when it cannot be read or does not say as a boolean whether the account has a password; either is logged.
   */
  async function readUser() {
    const read = await dataWriter.getBasicUserData().catch((e) => {
      log.error(`Error fetching basic user data: ${e?.message ?? 'No error message'}`, { err: e });
      return undefined;
    });
    if (!read) return undefined;
    // The gates are asked only about a user whose password fact was read.
    if (typeof read.passwordSet !== 'boolean') {
      log.error('The user-level data does not say whether the account has a password.');
      return undefined;
    }
    return read;
  }

  /**
   * The account's second factor and what the project asks of its contestants, or `undefined` after a failed read, which is logged. An unknown state shows no gate of the project's: the database counts none of the user's entities while the factor is owed, whatever this load shows.
   */
  async function readSecondFactor(): Promise<SecondFactorState | undefined> {
    return dataWriter.getSecondFactor({ contestant: true }).catch((e) => {
      log.error(
        `[Contestant App protected layout] Error reading the second factor: ${e?.message ?? 'No error message'}`,
        { err: e }
      );
      return undefined;
    });
  }

  /**
   * The application settings, through this request's own provider instance, built over the same cookie-bearing client. A failed read is logged and answered with empty settings, which the accessors read as the shipped defaults: contestant editing open and the default served types.
   */
  async function readAppSettings(): Promise<DPDataType['appSettings']> {
    const dataProvider = createDataProvider({ fetch, locals });
    return dataProvider.getAppSettings().catch((e): DPDataType['appSettings'] => {
      log.error(`[Contestant App protected layout] Error reading app settings: ${e?.message ?? 'No error message'}`, {
        err: e
      });
      return {};
    });
  }

  /**
   * The data of an admin acting as the entity the route names. Every refusal leads to that entity's page in the Admin App, which says why when it can: the admin's own gate or an entity type the project does not serve.
   */
  async function actAsData(type: string, id: string) {
    const adminApp = adminAppHost(event);
    const adminContestantPage = { route: 'AdminAppContestant', locale: lang, entityType: type, entityId: id } as const;
    const admin = await readUser();
    if (!admin) return await signOutToLogin(event, lang, 'loginFailed');
    const secondFactor = await dataWriter.getSecondFactor().catch((e) => {
      log.error(
        `[Contestant App protected layout] Error reading the second factor: ${e?.message ?? 'No error message'}`,
        { err: e }
      );
      return undefined;
    });
    // The Admin App's load answers a second factor that could not be read.
    if (
      !secondFactor ||
      firstNeededGate({ user: admin, passwordNeedsSecondFactor, secondFactor }, ADMIN_GATES) !== null
    )
      return redirectToAdminApp(303, adminApp, adminContestantPage);
    const appSettings = await readAppSettings();
    if (!getServedEntityTypes(appSettings).includes(type as ServedEntityType))
      return redirectToAdminApp(303, adminApp, adminContestantPage);
    const actAs: ActAsState = {
      entityType: type as ServedEntityType,
      entityId: id,
      contestantLock: contestantLockOf(appSettings),
      ...(adminApp && { adminApp })
    };
    return { gate: null, user: admin, entities: [] as Array<UserEntity>, actAs };
  }
}

/**
 * The identity provider's arrival marker as this request carries it: `created` or `existing`, and `null` for an absent cookie or any other value.
 * @param cookies - The request's cookies.
 * @returns The marker.
 */
function arrivalOf(cookies: Cookies): IdentityProviderArrival {
  const value = cookies.get(COOKIE.identityProviderArrival);
  return value === 'created' || value === 'existing' ? value : null;
}
