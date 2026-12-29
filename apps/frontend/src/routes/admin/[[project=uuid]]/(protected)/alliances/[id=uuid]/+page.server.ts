import { ALLIANCES } from '#lib/admin/entities/entities.ts';
import { entityRowLoad } from '#lib/server/admin/entityRoutes.ts';

/** One alliance, and its nominations. */
export const load = entityRowLoad(ALLIANCES);
