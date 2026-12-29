import { CONSTITUENCY_GROUPS } from '#lib/admin/structure/structure.ts';
import { collectionRowLoad } from '#lib/server/admin/collectionRoutes.ts';

/** One constituency group. */
export const load = collectionRowLoad(CONSTITUENCY_GROUPS);
