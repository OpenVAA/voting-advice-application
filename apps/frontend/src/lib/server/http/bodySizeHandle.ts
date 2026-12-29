import { UNIVERSAL_API_ROUTES } from '#lib/api/base/universalApiRoutes.ts';
import { ADMIN_COMMANDS } from '#lib/commands/admin/index.ts';
import { BODY_SIZE_CAP } from './bodySizeCap';
import type { Handle } from '@sveltejs/kit/hooks';
import type { CommandRegistry } from '#lib/commands/index.ts';

const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH']);

/**
 * Refuses an oversized request body with 413 before any other handler runs.
 *
 * `BODY_SIZE_LIMIT` is the deployment's ceiling, raised for the Commands marked `large` alone, the Admin App's imports and image and font uploads; every other POST, PUT or PATCH is held to {@link BODY_SIZE_CAP}. A body declared over the cap is refused, and so is a body sent without a `Content-Length`, whose size is unknown until it has been read. The exemption is matched on the route, so it holds under a locale prefix or a base path.
 */
export function bodySizeHandle({ event, resolve }: Parameters<Handle>[0]): ReturnType<Handle> {
  const { request } = event;
  if (!BODY_METHODS.has(request.method)) return resolve(event);
  if (event.route.id === UNIVERSAL_API_ROUTES.adminCommand && isLarge(event.params.command)) return resolve(event);
  const declared = request.headers.get('content-length');
  const tooLarge = declared === null ? request.body !== null : Number(declared) > BODY_SIZE_CAP;
  if (tooLarge) return new Response('Payload Too Large', { status: 413 });
  return resolve(event);
}

function isLarge(command: string | undefined): boolean {
  const commands: CommandRegistry = ADMIN_COMMANDS;
  return command !== undefined && Object.hasOwn(commands, command) && commands[command].large === true;
}
