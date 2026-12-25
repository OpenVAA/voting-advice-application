/**
 * Load one page of the Admin App's contestant list from the address bar, send or copy a contestant's links, act on many contestants at once, and export and import all entities.
 *
 * The load reads `url.searchParams` on purpose: the tab, the search, the filters and the page are all in the URL, and every change of them is a round trip to the server, which searches, filters and pages the list. Admin pages are outside the voter app's `(located)` group, so its rule against tracked URL reads does not reach them.
 *
 * Admission is the protected layout's. A user it does not admit is answered with no page and no call is made; the `contestant-admin` Edge Function refuses such a caller on its own as well.
 *
 * The load returns the parsed query and the page, or no page and `error` when the list could not be read. It never returns any part of the session.
 */

import { SERVED_ENTITY_TYPES } from '@openvaa/app-shared';
import { parseContestantListQuery } from '#lib/admin/contestants/listQuery.ts';
import { ENTITY_TRANSFER } from '#lib/admin/entities/entityTransfer.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { badInput } from '#lib/server/admin/actionFailures.ts';
import { transferActions } from '#lib/server/admin/collectionRoutes.ts';
import { contestantAdminFailure, contestantLinkActions } from '#lib/server/admin/contestantLinks.ts';
import { contestantSelectionActions } from '#lib/server/admin/contestantSelection.ts';
import { entityReader } from '#lib/server/admin/entityReader.ts';
import { adminFormAction } from '#lib/server/admin/requireAdminAction.ts';
import { contestantAppOrigin } from '#lib/server/project/appOrigins.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { ServedEntityType } from '@openvaa/app-shared';
import type { ContestantLinkChoices } from '#lib/admin/contestants/contestantLinks.ts';
import type { RequestEvent } from './$types';

export const actions = {
  /**
   * What a contestant's links can be made for: `getLinkChoices` answers `{ type: 'choices', choices }` for the posted contestant, or a refusal as `contestantAdminFailure` does.
   */
  getLinkChoices: adminFormAction(async ({ url }: RequestEvent, form, writer) => {
    const contestant = contestantOf(form);
    if (!contestant) return badInput();
    const [outcome, origin] = await Promise.all([
      writer.getContestantAccount(contestant.type, contestant.id),
      contestantAppOrigin({ url, untrack: (read) => read() }, () => writer.getPrimaryHost())
    ]);
    if (outcome.type !== 'success') return contestantAdminFailure(outcome, '[Admin App contestants]', 'getLinkChoices');
    const { accounts, invitations } = outcome.summary;
    const choices: ContestantLinkChoices = {
      accounts: accounts.map(({ user_id, email, privileged }) => ({ userId: user_id, email, privileged })),
      invitations: invitations
        .filter(({ kind, state }) => kind === 'email' && state === 'open')
        .map(({ id, email }) => ({ id, email })),
      contestantApp: origin !== null
    };
    return { type: 'choices' as const, choices };
  }),

  ...contestantLinkActions<RequestEvent>((_event, form) => contestantOf(form)),
  ...contestantSelectionActions,
  ...transferActions(ENTITY_TRANSFER, (writer, commit) => writer.importEntities(commit), entityReader)
};

export async function load({ fetch, locals, parent, url }) {
  const query = parseContestantListQuery(url.searchParams);
  const { admitted } = await parent();
  if (!admitted) return { query, page: null, error: false };

  const outcome = await createAdminWriter({ fetch, locals }).listContestants({ ...query, locale: getLocale() });
  if (outcome.type !== 'success') return { query, page: null, error: true };
  return { query, page: outcome.page, error: false };
}

/** The contestant a form names, or null. */
function contestantOf(form: FormData): { type: ServedEntityType; id: string } | null {
  const type = form.get('entityType') as ServedEntityType;
  const id = form.get('entityId');
  return SERVED_ENTITY_TYPES.includes(type) && isCanonicalUuid(id) ? { type, id } : null;
}
