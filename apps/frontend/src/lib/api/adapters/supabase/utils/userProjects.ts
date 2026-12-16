import { log, UserProjectsSchema } from '@openvaa/app-shared';
import { reportParseFailure } from './parseOutcome';
import type { UserProject } from '@openvaa/app-shared';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import type { SupabaseDatabase } from '../supabaseAdapter.type';

/** The outcome of reading the caller's projects. */
export type UserProjectsOutcome = { type: 'ok'; projects: Array<UserProject> } | { type: 'failure' };

/**
 * Read every project the signed-in caller's grants reach, through `get_user_projects`, which is scoped by identity and takes no project.
 * A failed call is logged with its code.
 * @param client - The request's own client.
 * @returns `ok` with the projects, or a failure.
 */
export async function readUserProjects(client: SupabaseClient<SupabaseDatabase>): Promise<UserProjectsOutcome> {
  const { data, error } = await client.rpc('get_user_projects');
  if (error) {
    log.warn("The caller's projects could not be read.", { call: 'get_user_projects', code: error.code });
    return { type: 'failure' };
  }
  const parsed = UserProjectsSchema.safeParse(data);
  if (!parsed.success) return reportAnswerFailure(parsed.error);
  return { type: 'ok', projects: parsed.data };
}

/**
 * Log an answer that did not match the schema, with the refused paths only, never a value.
 * @param error - The schema's error.
 * @returns A failure.
 */
function reportAnswerFailure(error: z.ZodError): { type: 'failure' } {
  reportParseFailure(
    "The caller's projects did not match their schema.",
    { column: 'get_user_projects' },
    error.issues.map((issue) => ({ path: issue.path.join('.') })),
    false
  );
  return { type: 'failure' };
}
