/**
 * Load one contestant for the Admin App's contestant page.
 *
 * The entity is read through the admin's own row-level security, the support summary through the `contestant-admin` Edge Function, and the nominations with what they can be made of. An entity this project does not have, or that the admin cannot see, is a 404. Nominations that could not be read are null and the page still renders, and so is what decides whether voters see the contestant. The load also answers the origin the project's Contestant App is served on, null when the project has none to link to. A user the protected layout did not admit is answered with nothing and no call is made. The load never returns any part of the session.
 */

import { log } from '@openvaa/app-shared';
import { error } from '@sveltejs/kit';
import { CONTESTANTS } from '#lib/admin/entities/entities.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { t } from '#lib/i18n/index.ts';
import { match as isServedEntityType } from '#lib/routes/matchers/servedEntityType.ts';
import { readEntityNominations } from '#lib/server/admin/nominations.ts';
import { contestantAppOrigin } from '#lib/server/project/appOrigins.ts';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { EntityCollection } from '#lib/api/adminWriter.ts';

/** The prefix of every record this page logs. */
const LOG_PREFIX = '[Admin App contestant]';

export async function load({ fetch, locals, params, parent, url, untrack }) {
  const { admitted } = await parent();
  if (!admitted) return { contestant: null };

  const type = entityTypeOf(params.entityType);
  const writer = createAdminWriter({ fetch, locals });
  const [entity, account, nominations, contestantApp, visibility] = await Promise.all([
    writer.getContestantEntity(type, params.entityId),
    writer.getContestantAccount(type, params.entityId),
    readEntityNominations(writer, type, params.entityId),
    contestantAppOrigin({ url, untrack }, () => writer.getPrimaryHost()),
    writer.getVoterVisibility(CONTESTANTS[type].name as EntityCollection, params.entityId)
  ]);
  if (entity.type === 'not-found' || (account.type === 'refused' && account.reason === 'not-found'))
    error(404, t('error.404'));
  if (entity.type !== 'success' || account.type !== 'success') {
    log.error(`${LOG_PREFIX} The contestant could not be read.`, { entity: entity.type, account: account.type });
    return { contestant: null, failed: true as const };
  }
  return {
    contestant: { type, entity: entity.entity, summary: account.summary },
    ...nominations,
    contestantAppOrigin: contestantApp,
    visibility: visibility.type === 'success' ? visibility.visibility : null
  };
}

/** The entity type param, which the route's matcher has already admitted. */
function entityTypeOf(param: string): ServedEntityType {
  if (!isServedEntityType(param)) error(404, t('error.404'));
  return param;
}
