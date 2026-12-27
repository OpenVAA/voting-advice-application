import { ELECTIONS } from '#lib/admin/structure/structure.ts';
import { collectionListLoad } from '#lib/server/admin/collectionRoutes.ts';

/** The elections of the project. */
export const load = collectionListLoad(ELECTIONS);
