/** One alliance: its saves, with its image, and its delete with a preview of what goes with it, and its nominations. */

import { ALLIANCES } from '#lib/admin/entities/entities.ts';
import { entityRowRoute } from '#lib/server/admin/entityRoutes.ts';

const route = entityRowRoute(ALLIANCES);

export const load = route.load;
export const actions = route.actions;
