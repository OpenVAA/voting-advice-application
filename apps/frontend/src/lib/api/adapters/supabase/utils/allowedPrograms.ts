import { log } from '@openvaa/app-shared';
import { z } from 'zod';
import { reportAnswerMismatch } from './parseOutcome';
import { isRefusal } from './refusalCodes';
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

const ProgramProjectsSchema = z.array(
  z.object({ id: z.string(), name: z.string(), programs_on: z.boolean(), can_change: z.boolean() })
);

/** A project a program may be let into. `programs_on` says whether the project has connected programs switched on: a program reaches nothing in one that has not. `can_change` is false for a program whose user lets it only read. */
export type ProgramProject = z.infer<typeof ProgramProjectsSchema>[number];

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
 * Read the projects a program may be let into: for the user, those whose content they may read; for a program, those the user chose for it.
 * @param client - The caller's own client.
 * @returns The projects by name, or `undefined` when they could not be read.
 */
export async function readProgramProjects(client: Client): Promise<Array<ProgramProject> | undefined> {
  const { data, error } = await client.rpc('list_program_projects');
  if (error) {
    log.error('The projects for programs could not be read.', { call: 'list_program_projects', code: error.code });
    return undefined;
  }
  const parsed = ProgramProjectsSchema.safeParse(data);
  if (parsed.success) return parsed.data;
  reportAnswerMismatch('The projects for programs did not match their schema.', 'list_program_projects', parsed.error);
  return undefined;
}

/**
 * Count a call of the program the client acts for.
 * @param client - The program's own client.
 * @returns Whether the call may be made: false when the program has made as many in a minute as the deployment lets it, `undefined` when the user lets the program reach nothing.
 * @throws When the call could not be counted.
 */
export async function countProgramCall(client: Client): Promise<boolean | undefined> {
  const { data, error } = await client.rpc('count_program_call');
  if (!error) return data;
  if (isRefusal(error, 'forbidden')) return undefined;
  throw new Error(`count_program_call: ${error.code}`);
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
