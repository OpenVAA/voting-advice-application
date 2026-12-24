import { normaliseProjectId } from '#lib/utils/projectId.ts';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseDatabase } from '../supabaseAdapter.type';

/**
 * Ask `project_for_host` for the project a host serves.
 *
 * The database normalises the host and decides alone: it answers the project of a verified host of a project that is not archived, and NULL for any other host. The generated type declares the answer non-null, so the answer is checked here: only a canonical uuid is a project.
 * @param client - A client that may call the function; the anonymous client is enough.
 * @param host - The host as the request carries it, possibly with a port.
 * @param signal - Abandons the call when it aborts.
 * @returns The project's id, normalised, or `null` when the host serves no project.
 * @throws When the call fails. The error names the function and the error code, never the host.
 */
export async function readProjectForHost(
  client: SupabaseClient<SupabaseDatabase>,
  host: string,
  signal?: AbortSignal
): Promise<string | null> {
  const call = client.rpc('project_for_host', { p_host: host });
  const { data, error } = await (signal ? call.abortSignal(signal) : call);
  if (error) throw new Error(`project_for_host failed: ${error.code ?? 'no code'}`);
  const answer: unknown = data;
  if (typeof answer !== 'string') return null;
  const projectId = normaliseProjectId(answer);
  return isCanonicalUuid(projectId) ? projectId : null;
}
