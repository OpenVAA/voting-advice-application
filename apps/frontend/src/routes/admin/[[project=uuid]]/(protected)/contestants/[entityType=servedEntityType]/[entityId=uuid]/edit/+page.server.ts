import { CONTESTANTS } from '#lib/admin/entities/entities.ts';
import { collectionRowLoad } from '#lib/server/admin/collectionRoutes.ts';
import type { ServedEntityType } from '@openvaa/app-shared';

/** Every stored field of one candidate or party. */
export const load = collectionRowLoad(({ entityType }) => CONTESTANTS[entityType as ServedEntityType], 'entityId');
