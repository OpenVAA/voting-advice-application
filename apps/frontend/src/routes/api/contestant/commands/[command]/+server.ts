/**
 * POST /api/contestant/commands/[command] Run a Command of the Contestant App
 *
 * The body is the Command's payload, as `encodeCommandBody` writes it, and the answer its `CommandResult`, with the result's own status. A request with no session is refused before the body is read. An unknown name answers 404.
 */
import { json } from '@sveltejs/kit';
import { decodeCommandBody } from '#lib/commands/commandBody.ts';
import { contestantAppCommandOf, runContestantAppCommand } from '#lib/server/commands/contestant/index.ts';
import type { RequestEvent } from './$types';

export async function POST({ fetch, locals, params, request }: RequestEvent) {
  const name = contestantAppCommandOf(params.command);
  if (!name) return json({ error: 'Not found' }, { status: 404 });
  const result = await runContestantAppCommand(name, () => decodeCommandBody(request), { fetch, locals });
  return json(result, { status: result.status ?? 500 });
}
