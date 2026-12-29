import { CONSTITUENCY_GROUPS } from '#lib/admin/structure/structure.ts';
import { collectionNewLoad } from '#lib/server/admin/collectionRoutes.ts';

/** What a new constituency group can refer to. */
export const load = collectionNewLoad(CONSTITUENCY_GROUPS);
