import type { Handle } from '@sveltejs/kit/hooks';

/** The largest request body, in bytes, this server accepts outside the Admin App's uncapped actions: adapter-node's default of 512K. */
export const BODY_SIZE_CAP = 512 * 1024;

/** The Admin App's actions held only to `BODY_SIZE_LIMIT`, by route id: the branding uploads, the question import and the image uploads. */
const UNCAPPED_ACTIONS: Readonly<Record<string, ReadonlySet<string>>> = {
  '/admin/(protected)/branding': new Set(['?/saveFont', '?/saveImage', '?/savePartnerLogo', '?/savePageHero']),
  '/admin/(protected)/questions': new Set(['?/exportQuestions', '?/checkImport', '?/commitImport']),
  '/admin/(protected)/contestants/[entityType=servedEntityType]/[entityId=uuid]': new Set(['?/uploadImage']),
  '/admin/(protected)/pending-tasks': new Set(['?/uploadPartyImage'])
};
const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH']);

/**
 * Refuses an oversized request body with 413 before any other handler runs.
 *
 * `BODY_SIZE_LIMIT` is the deployment's ceiling, raised for the Admin App's branding uploads, question import and image uploads alone; every other POST, PUT or PATCH is held to {@link BODY_SIZE_CAP}. A body declared over the cap is refused, and so is a body sent without a `Content-Length`, whose size is unknown until it has been read. The exemption is matched on the route id, so it holds under a locale prefix or a base path.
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
