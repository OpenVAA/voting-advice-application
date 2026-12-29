import { CONSTITUENCIES } from '#lib/admin/structure/structure.ts';
import { collectionRowLoad } from '#lib/server/admin/collectionRoutes.ts';

/** One constituency. */
export const load = collectionRowLoad(CONSTITUENCIES);
