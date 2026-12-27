import { CONSTITUENCIES } from '#lib/admin/structure/structure.ts';
import { collectionListLoad } from '#lib/server/admin/collectionRoutes.ts';

/** The constituencies of the project. */
export const load = collectionListLoad(CONSTITUENCIES);
