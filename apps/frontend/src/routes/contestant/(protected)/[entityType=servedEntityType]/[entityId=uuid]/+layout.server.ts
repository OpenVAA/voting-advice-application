/**
 * Load the entity the URL names for a signed-in user of the Contestant App (server-side). It reads, in order:
 *
 * 1. **The parent.** The user-level load's `gate`, `entities` and `actAs`, awaited before anything else. While a gate is pending the load returns an empty object and reads nothing, so a gated user's entity is never read.
 * 2. **Membership.** The entity named by the `entityType` and `entityId` route params must be in the user's served list. When it is not, or the list could not be read, the user is redirected to the app root and no entity is read. An admin acting as an entity has no list: the parent has already decided that the route names an entity of a served type the admin does not edit, and that entity is read.
 * 3. **The entity.** The listed entity, with its nominations, in the locale of the request. When the read finds no entity, or is refused the entity's nominations, the user is redirected to the app root. When it is the only entity they are listed with, the app root would lead them straight back here, so that is logged and answered as a failed read instead. An admin acting as the entity reads it through the admin's reads, which serve an entity with no account as well, and is redirected to the Admin App's contestant list when that read finds none. When the read fails, whether on a schema mismatch, a network error or a server error, the failure is logged and the load returns `{ entityReadFailed: true }`, which the layout shows as the read-failure view: the user stays signed in and can try again.
 * 4. **The questions.** The question data of the elections the entity is nominated in, in the same locale. An entity with no nomination is asked no question: none is read for it, and it is served with question data that holds no category and no question.
 *
 * The load returns `{ questionData, contestantUserData }`, where `questionData` is the error itself when the question read fails, or `{ entityReadFailed: true }` when the entity cannot be read.
 *
 * The URL never decides what is served: the user's own list does, or for an admin acting as an entity the parent's decision, and the read that follows runs on the user's own rights. Every refusal of an entity the user may not edit is the same redirect, with the same status and the same target, whether the entity is another user's, of a type the project does not serve, named under the wrong type, no longer listed or, for a user listed with several, not found. Nobody is signed out over one, and nothing in the answer differs by whether the id exists. A failed read is not a refusal: it is shown to the user, who is not signed out over it either.
 *
 * The load reads the `entityType` and `entityId` route params and no other, no `url` property and no `route`. It registers `CONTESTANT_ENTITY_DEPENDENCY`, so it reruns when the selected entity changes and when the entity layout invalidates that key on a navigation inside the entity. It takes `depends`, `fetch`, `locals`, `params` and `parent` from the request event and nothing else. It signs nobody out.
 *
 * Every authenticated call runs on `event.locals.supabase`, the server client built over this request's session cookies.
 */

import { log } from '@openvaa/app-shared';
import { removeDuplicates } from '@openvaa/data';
import { redirect } from '@sveltejs/kit';
import { createDataProvider } from '#lib/api/dataProvider.ts';
import { createDataWriter } from '#lib/api/dataWriter.ts';
import { hasNomination } from '#lib/contestant/tasks/index.ts';
import { CONTESTANT_ENTITY_DEPENDENCY } from '#lib/contestant/utils/entityDependency.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { buildRoute } from '#lib/routes/index.ts';
import { redirectToAdminApp } from '#lib/server/project/appOrigins.ts';

export async function load({ depends, fetch, locals, params, parent }) {
  depends(CONTESTANT_ENTITY_DEPENDENCY);

  // Stage 1: the parent, which decides whether an entity is read at all.
  const parentData = await parent();
  if (parentData.gate !== null) return {};
  const { entities, actAs } = parentData;

  // The two params that name the entity, and the load's only param reads.
  const { entityType, entityId } = params;

  const lang = getLocale();
  /** Where every refusal of an entity the user may not edit leads. */
  const appRoot = buildRoute({ route: 'ContestantAppHome', locale: lang });

  // Stage 2: the entity the URL names must be one the user is listed with, or the one the parent decided an admin acts as.
  const target = actAs
    ? { type: actAs.entityType, id: actAs.entityId }
    : entities?.find((entity) => entity.type === entityType && entity.id === entityId);
  if (!target) redirect(307, appRoot);

  // A writer this request alone holds, over the cookie-bearing client `hooks.server.ts` built for this request, so the authenticated read below runs on THIS user's session cookies and cannot be rebound by a concurrent request.
  const dataWriter = createDataWriter({ fetch, locals });

  // Stage 3: the entity. No row and a failed read are different facts at the writer, and different outcomes here.
  const options = { type: target.type, id: target.id, loadNominations: true as const, locale: lang };
  const read = await dataWriter
    .getEntityUserData(options)
    .then((value) => ({ failed: false as const, value }))
    .catch((e) => {
      log.error(`Error fetching user data: ${e?.message ?? 'No error message'}`, { err: e });
      return { failed: true as const };
    });
  if (read.failed) return { entityReadFailed: true as const };
  const userData = read.value;
  if (!userData) {
    if (actAs)
      redirectToAdminApp(307, actAs.adminApp, {
        route: 'AdminAppContestantList',
        entityType: 'candidate',
        locale: lang
      });
    // The app root sends a user with one entity to that entity, so a redirect there would loop.
    if (entities?.length === 1) {
      log.error("The user's only listed entity was not found or its nominations were refused");
      return { entityReadFailed: true as const };
    }
    redirect(307, appRoot);
  }

  // Stage 4: the questions. An entity with no nomination has no election to scope a question read by, so none is made and no question of the project is served to it.
  const { nominations } = userData;
  if (!hasNomination(nominations)) {
    return { questionData: { categories: [], questions: [] }, contestantUserData: userData };
  }
  const electionId = removeDuplicates(nominations.map((n) => n.electionId));

  // This request's own provider instance, built over the same cookie-bearing client and likewise reachable from nowhere else.
  const dataProvider = createDataProvider({ fetch, locals });
  // Awaited, so that the load returns no promise for SvelteKit to stream.
  const questionData = await dataProvider.getQuestionData({ electionId, locale: lang }).catch((e) => e);

  return {
    questionData,
    contestantUserData: userData
  };
}
