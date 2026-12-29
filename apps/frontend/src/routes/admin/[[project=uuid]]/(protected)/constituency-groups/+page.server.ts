import { CONSTITUENCY_GROUPS } from '#lib/admin/structure/structure.ts';
import { collectionListLoad } from '#lib/server/admin/collectionRoutes.ts';

/** The constituency groups of the project. */
export const load = collectionListLoad(CONSTITUENCY_GROUPS);
