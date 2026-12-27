import { ALLIANCES } from '#lib/admin/entities/entities.ts';
import { collectionNewLoad } from '#lib/server/admin/collectionRoutes.ts';

/** What a new alliance can refer to. */
export const load = collectionNewLoad(ALLIANCES);
