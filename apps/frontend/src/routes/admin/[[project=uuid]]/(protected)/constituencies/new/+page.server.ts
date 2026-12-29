import { CONSTITUENCIES } from '#lib/admin/structure/structure.ts';
import { collectionNewLoad } from '#lib/server/admin/collectionRoutes.ts';

/** What a new constituency can refer to. */
export const load = collectionNewLoad(CONSTITUENCIES);
