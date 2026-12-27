import { ELECTIONS } from '#lib/admin/structure/structure.ts';
import { collectionRowLoad } from '#lib/server/admin/collectionRoutes.ts';

/** One election. */
export const load = collectionRowLoad(ELECTIONS);
