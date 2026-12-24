/** The factions of the project. */

import { FACTIONS } from '#lib/admin/entities/entities.ts';
import { collectionListLoad } from '#lib/server/admin/collectionRoutes.ts';

export const load = collectionListLoad(FACTIONS);
