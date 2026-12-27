import { log } from '@openvaa/app-shared';
import { z } from 'zod';
import { reportAnswerMismatch } from './parseOutcome';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseDatabase } from '../supabaseAdapter.type';

/**
 * What the signed-in caller lets each connected program reach. The functions are scoped by identity: each acts on the caller's own choices only.
 */

type Client = SupabaseClient<SupabaseDatabase>;

const AllowedProgramsSchema = z.array(
  z.object({
    client_id: z.string(),
    can_change: z.boolean(),
    projects: z.array(z.object({ id: z.string(), name: z.string(), programs_on: z.boolean() }))
  })
);

/** One program's stored choice. */
export type AllowedProgramRow = z.infer<typeof AllowedProgramsSchema>[number];

/** The outcome of reading the caller's choices. */
export type AllowedProgramsOutcome = { type: 'success'; programs: Array<AllowedProgramRow> } | { type: 'failure' };

/**
 * Read what the caller lets every program reach.
 * @param client - The request's own client.
 */
export async function readAllowedPrograms(client: Client): Promise<AllowedProgramsOutcome> {
  const { data, error } = await client.rpc('list_allowed_programs');
  if (error) {
    log.error('The allowed programs could not be read.', { call: 'list_allowed_programs', code: error.code });
    return { type: 'failure' };
  }
  const parsed = AllowedProgramsSchema.safeParse(data);
  if (!parsed.success) {
    return reportAnswerMismatch(
      'The allowed programs did not match their schema.',
      'list_allowed_programs',
      parsed.error
    );
  }
  return { type: 'success', programs: parsed.data };
}

/**
 * Store what a program may reach, replacing an earlier choice.
 * @param client - The request's own client.
 * @param access - The program, the ids of the chosen projects, and whether it may change their content.
 * @returns Whether it was stored.
 */
export async function storeAllowedProgram(
  client: Client,
  { programId, projectIds, canChange }: { programId: string; projectIds: Array<string>; canChange: boolean }
): Promise<boolean> {
  const { error } = await client.rpc('allow_program', {
    p_client_id: programId,
    p_project_ids: projectIds,
    p_can_change: canChange
  });
  if (error) log.error("A program's access could not be stored.", { call: 'allow_program', code: error.code });
  return !error;
}

/**
 * Remove what a program may reach, which ends its access with its next request.
 * @param client - The request's own client.
 * @param programId - The program.
 * @returns Whether it was removed.
 */
export async function removeAllowedProgram(client: Client, programId: string): Promise<boolean> {
  const { error } = await client.rpc('remove_allowed_program', { p_client_id: programId });
  if (error)
    log.error("A program's access could not be removed.", { call: 'remove_allowed_program', code: error.code });
  return !error;
}
