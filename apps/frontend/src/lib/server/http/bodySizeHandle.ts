import { UNIVERSAL_API_ROUTES } from '#lib/api/base/universalApiRoutes.ts';
import { ADMIN_COMMANDS } from '#lib/commands/admin/index.ts';
import { CONTESTANT_APP_COMMANDS } from '#lib/commands/contestant/index.ts';
import { BODY_SIZE_CAP } from './bodySizeCap';
import type { Handle } from '@sveltejs/kit/hooks';
import type { CommandRegistry } from '#lib/commands/index.ts';

const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH']);

/** The Commands each route of Commands serves. */
const COMMANDS_OF_ROUTE: ReadonlyMap<string | null, CommandRegistry> = new Map<string, CommandRegistry>([
  [UNIVERSAL_API_ROUTES.adminCommand, ADMIN_COMMANDS],
  [UNIVERSAL_API_ROUTES.contestantAppCommand, CONTESTANT_APP_COMMANDS]
]);

/**
 * Refuses an oversized request body with 413 before any other handler runs.
 *
 * `BODY_SIZE_LIMIT` is the deployment's ceiling, raised for the Commands marked `large` alone, such as the Admin App's imports and an image of either app; every other POST, PUT or PATCH is held to {@link BODY_SIZE_CAP}. A body declared over the cap is refused, and so is a body sent without a `Content-Length`, whose size is unknown until it has been read. The exemption is matched on the route, so it holds under a locale prefix or a base path.
 */
export function bodySizeHandle({ event, resolve }: Parameters<Handle>[0]): ReturnType<Handle> {
  const { request } = event;
  if (!BODY_METHODS.has(request.method)) return resolve(event);
  if (isLarge(COMMANDS_OF_ROUTE.get(event.route.id), event.params.command)) return resolve(event);
  const declared = request.headers.get('content-length');
  const tooLarge = declared === null ? request.body !== null : Number(declared) > BODY_SIZE_CAP;
  if (tooLarge) return new Response('Payload Too Large', { status: 413 });
  return resolve(event);
}

function isLarge(commands: CommandRegistry | undefined, command: string | undefined): boolean {
  return !!commands && command !== undefined && Object.hasOwn(commands, command) && commands[command].large === true;
}
