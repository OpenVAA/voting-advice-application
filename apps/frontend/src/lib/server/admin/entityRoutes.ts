/** The page an alliance or a faction is edited on: that of its described collection, with the entity's nominations. */

import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { collectionRowRoute } from './collectionRoutes';
import { nominationActions, readEntityNominations } from './nominations';
import type { RequestEvent, ServerLoadEvent } from '@sveltejs/kit';
import type { AdminCollection } from '#lib/admin/collections/collectionDescription.ts';
import type { PageAccess } from './collectionPages';

type Params = { id: string };

/**
 * The load and the actions of an entity's page, whose parameter `id` names the entity.
 * @param collection - The entity's collection.
 */
export function entityRowRoute(collection: AdminCollection) {
  const route = collectionRowRoute(collection);
  const type = collection.entity!.type;
  return {
    load: async (event: ServerLoadEvent<Params, PageAccess & Record<string, unknown>>) => {
      const { admitted } = await event.parent();
      const [editor, nominations] = await Promise.all([
        route.load(event),
        admitted ? readEntityNominations(createAdminWriter(event), type, event.params.id) : null
      ]);
      return { ...editor, nominations };
    },
    actions: {
      ...route.actions,
      ...nominationActions(({ params }: RequestEvent<Params>) => ({ type, id: params.id }))
    }
  };
}
