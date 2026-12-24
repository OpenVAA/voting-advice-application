/** The alliances of the project. */

import { ALLIANCES } from '#lib/admin/entities/entities.ts';
import { collectionListLoad } from '#lib/server/admin/collectionRoutes.ts';

export const load = collectionListLoad(ALLIANCES);
