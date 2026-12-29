import { SupabaseSessionWriter } from './adapters/supabase/sessionWriter/supabaseSessionWriter';
import type { SessionClient } from './adapters/supabase/sessionWriter/supabaseSessionWriter';
import type { SessionWriter } from './base/sessionWriter.type';

/**
 * Obtain a `SessionWriter` for one request, over the request's own client, so that a session it starts reaches the browser on that request's response, or for a page's load that asks whether a session is left.
 * @param source.locals - The request's locals, on the server.
 * @param source.client - The client of the parent load, in a universal load, which calls `isSignedOut` alone.
 * @returns A new writer.
 */
export function createSessionWriter(
  source: { locals: Pick<App.Locals, 'supabase'> } | { client: SessionClient }
): SessionWriter {
  return new SupabaseSessionWriter('locals' in source ? source.locals.supabase : source.client);
}
