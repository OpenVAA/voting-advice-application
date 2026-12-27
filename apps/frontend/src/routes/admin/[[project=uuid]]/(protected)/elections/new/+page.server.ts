import { ELECTIONS } from '#lib/admin/structure/structure.ts';
import { collectionNewLoad } from '#lib/server/admin/collectionRoutes.ts';

/** What a new election can refer to. */
export const load = collectionNewLoad(ELECTIONS);
