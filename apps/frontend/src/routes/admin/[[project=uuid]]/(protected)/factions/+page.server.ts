import { FACTIONS } from '#lib/admin/entities/entities.ts';
import { collectionListLoad } from '#lib/server/admin/collectionRoutes.ts';

/** The factions of the project. */
export const load = collectionListLoad(FACTIONS);
