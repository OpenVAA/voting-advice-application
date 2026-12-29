import { ALLIANCES } from '#lib/admin/entities/entities.ts';
import { collectionListLoad } from '#lib/server/admin/collectionRoutes.ts';

/** The alliances of the project. */
export const load = collectionListLoad(ALLIANCES);
