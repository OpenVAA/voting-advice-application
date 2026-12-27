import { FACTIONS } from '#lib/admin/entities/entities.ts';
import { collectionNewLoad } from '#lib/server/admin/collectionRoutes.ts';

/** What a new faction can refer to. */
export const load = collectionNewLoad(FACTIONS);
