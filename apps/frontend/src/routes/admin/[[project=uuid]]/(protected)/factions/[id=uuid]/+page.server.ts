import { FACTIONS } from '#lib/admin/entities/entities.ts';
import { entityRowLoad } from '#lib/server/admin/entityRoutes.ts';

/** One faction, and its nominations. */
export const load = entityRowLoad(FACTIONS);
