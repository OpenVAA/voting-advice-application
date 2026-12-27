import { ALLIANCES, CANDIDATES, FACTIONS, ORGANIZATIONS } from '#lib/admin/entities/entities.ts';
import { CONSTITUENCIES, CONSTITUENCY_GROUPS, ELECTIONS } from '#lib/admin/structure/structure.ts';
import type { CollectionTable } from '#lib/api/adminWriter.ts';
import type { AdminCollection } from './collectionDescription';

/** Every collection whose rows the Admin App edits one by one, by table. */
export const COLLECTIONS: Readonly<Record<CollectionTable, AdminCollection>> = {
  elections: ELECTIONS,
  constituency_groups: CONSTITUENCY_GROUPS,
  constituencies: CONSTITUENCIES,
  candidates: CANDIDATES,
  organizations: ORGANIZATIONS,
  factions: FACTIONS,
  alliances: ALLIANCES
};
