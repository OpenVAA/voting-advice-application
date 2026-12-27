/**
 * POST /api/admin/[<project>/]commands/[command] Run a Command of the Admin App
 *
 * The body is the Command's payload, as `encodeCommandBody` writes it, and the answer its `CommandResult`, with the result's own status. The admin gate runs before the body is read. An unknown name answers 404.
 */
import { json } from '@sveltejs/kit';
import { decodeCommandBody } from '#lib/commands/commandBody.ts';
import { adminCommandOf, runAdminCommand } from '#lib/server/commands/admin/index.ts';
import type { RequestEvent } from './$types';

export async function POST({ fetch, locals, params, request, url }: RequestEvent) {
  const name = adminCommandOf(params.command);
  if (!name) return json({ error: 'Not found' }, { status: 404 });
  const result = await runAdminCommand(name, () => decodeCommandBody(request), { fetch, locals, origin: url.origin });
  return json(result, { status: result.status ?? 500 });
}
