import { ROUTE } from '#lib/routes/route.ts';
import type { Handle } from '@sveltejs/kit/hooks';

/** The largest request body, in bytes, this server accepts outside the Admin App's uncapped actions: adapter-node's default of 512K. */
export const BODY_SIZE_CAP = 512 * 1024;

/** The actions of a page that exports and imports described collections. */
const TRANSFER_ACTIONS: ReadonlySet<string> = new Set(['?/exportRows', '?/checkImport', '?/commitImport']);

/** The action of an entity's editor that takes its images. */
const ENTITY_SAVE_ACTIONS: ReadonlySet<string> = new Set(['?/save']);

/** The Admin App's actions held only to `BODY_SIZE_LIMIT`, by route id: the imports, the branding uploads and the image uploads. */
const UNCAPPED_ACTIONS: Readonly<Record<string, ReadonlySet<string>>> = {
  [ROUTE.AdminAppBranding]: new Set(['?/saveFont', '?/saveImage', '?/savePartnerLogo', '?/savePageHero']),
  [ROUTE.AdminAppQuestions]: new Set(['?/exportQuestions', '?/checkImport', '?/commitImport']),
  [ROUTE.AdminAppElections]: TRANSFER_ACTIONS,
  [ROUTE.AdminAppConstituencyGroups]: TRANSFER_ACTIONS,
  [ROUTE.AdminAppConstituencies]: TRANSFER_ACTIONS,
  [ROUTE.AdminAppContestants]: TRANSFER_ACTIONS,
  [ROUTE.AdminAppAlliances]: TRANSFER_ACTIONS,
  [ROUTE.AdminAppFactions]: TRANSFER_ACTIONS,
  [ROUTE.AdminAppProjectFile]: TRANSFER_ACTIONS,
  [ROUTE.AdminAppTexts]: TRANSFER_ACTIONS,
  [ROUTE.AdminAppContestant]: new Set(['?/uploadImage']),
  [ROUTE.AdminAppContestantEdit]: ENTITY_SAVE_ACTIONS,
  [ROUTE.AdminAppAlliance]: ENTITY_SAVE_ACTIONS,
  [ROUTE.AdminAppFaction]: ENTITY_SAVE_ACTIONS,
  [ROUTE.AdminAppPendingTasks]: new Set(['?/uploadPartyImage'])
};
const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH']);

/**
 * Refuses an oversized request body with 413 before any other handler runs.
 *
 * `BODY_SIZE_LIMIT` is the deployment's ceiling, raised for the Admin App's imports, branding uploads and image uploads alone; every other POST, PUT or PATCH is held to {@link BODY_SIZE_CAP}. A body declared over the cap is refused, and so is a body sent without a `Content-Length`, whose size is unknown until it has been read. The exemption is matched on the route id, so it holds under a locale prefix or a base path.
 */
export function bodySizeHandle({ event, resolve }: Parameters<Handle>[0]): ReturnType<Handle> {
  const { request } = event;
  if (!BODY_METHODS.has(request.method)) return resolve(event);
  const routeId = event.route.id;
  if (routeId && UNCAPPED_ACTIONS[routeId]?.has(event.url.search)) return resolve(event);
  const declared = request.headers.get('content-length');
  const tooLarge = declared === null ? request.body !== null : Number(declared) > BODY_SIZE_CAP;
  if (tooLarge) return new Response('Payload Too Large', { status: 413 });
  return resolve(event);
}
