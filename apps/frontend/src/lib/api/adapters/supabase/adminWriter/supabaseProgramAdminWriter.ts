import { log } from '@openvaa/app-shared';
import { z } from 'zod';
import { UniversalAdapter } from '#lib/api/base/universalAdapter.ts';
import { supabaseAdapterMixin } from '../supabaseAdapter';
import { reportAnswerMismatch } from '../utils/parseOutcome';
import { isRefusal } from '../utils/refusalCodes';
import type { AuthError } from '@supabase/supabase-js';
import type {
  AllowedProgram,
  ProgramAdminWriter,
  ProgramAnswer,
  ProgramProject,
  ProgramRequest
} from '#lib/api/base/adminWriter/programs.type.ts';
import type { DataWriterConfig } from '../supabaseAdapter.type';

/** The caller's stored choices, one of each program. */
const AllowedProgramsSchema = z.array(
  z.object({
    client_id: z.string(),
    can_change: z.boolean(),
    must_allow_again: z.boolean(),
    projects: z.array(z.object({ id: z.string(), name: z.string(), programs_on: z.boolean() }))
  })
);

const ProgramProjectsSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    programs_on: z.boolean(),
    can_change: z.boolean(),
    must_allow_again: z.boolean()
  })
) satisfies z.ZodType<Array<ProgramProject>>;

/**
 * Supabase implementation of the programs a user allows to act for them, over Supabase Auth's OAuth server. A program Auth lets in reaches nothing until `allow_program` has stored the projects the user chose.
 *
 * The database functions called here are scoped by identity: each reads or changes only what is the caller's own.
 */
export class SupabaseProgramAdminWriter extends supabaseAdapterMixin(UniversalAdapter) implements ProgramAdminWriter {
  /**
   * @param config - This request's own client, its `fetch` and the locales it extracts JSONB in. Its project may be `null`, since no method here reads one.
   *
   * Declared explicitly rather than inherited: the mixin's construct signature erases its parameter types, so without this signature an adapter built from any argument at all would typecheck.
   */
  constructor(config: DataWriterConfig) {
    super(config);
  }

  async getProgramRequest(authorizationId: string): Promise<ProgramRequest> {
    const { data, error } = await this.supabase.auth.oauth.getAuthorizationDetails(authorizationId);
    if (error || !data) return unansweredOutcome(error, 'A program’s request could not be read.');
    if (!('client' in data)) return { type: 'answered', redirectUrl: data.redirect_url };
    const { protocol, host } = new URL(data.redirect_uri);
    if (SCRIPT_SCHEMES.has(protocol)) return scriptAddress();
    return {
      type: 'request',
      authorizationId,
      program: { id: data.client.id, name: data.client.name },
      returnsTo: host && /^https?:$/.test(protocol) ? host : protocol
    };
  }

  async listProgramProjects(): Promise<Array<ProgramProject> | undefined> {
    const { data, error } = await this.supabase.rpc('list_program_projects');
    if (error) {
      log.error('The projects for programs could not be read.', { call: 'list_program_projects', code: error.code });
      return undefined;
    }
    const parsed = ProgramProjectsSchema.safeParse(data);
    if (parsed.success) return parsed.data;
    reportAnswerMismatch(
      'The projects for programs did not match their schema.',
      'list_program_projects',
      parsed.error
    );
    return undefined;
  }

  /** The choice is stored before the request is answered, and removed again when the answer cannot be given. */
  async allowProgram(
    authorizationId: string,
    { projectIds, canChange }: { projectIds: ReadonlyArray<string>; canChange: boolean }
  ): Promise<ProgramAnswer> {
    const request = await this.getProgramRequest(authorizationId);
    if (request.type !== 'request') return request;
    const programId = request.program.id;
    if (!(await this.#storeAllowedProgram(programId, projectIds, canChange))) return { type: 'failed' };
    const { data, error } = await this.supabase.auth.oauth.approveAuthorization(authorizationId, ANSWER_OPTIONS);
    if (!error && data) return { type: 'answered', redirectUrl: data.redirect_url };
    await this.#removeAllowedProgram(programId);
    return unansweredOutcome(error, 'A program could not be allowed.');
  }

  async denyProgram(authorizationId: string): Promise<ProgramAnswer> {
    const { data, error } = await this.supabase.auth.oauth.denyAuthorization(authorizationId, ANSWER_OPTIONS);
    if (error || !data) return unansweredOutcome(error, 'A program could not be refused.');
    if (SCRIPT_SCHEMES.has(new URL(data.redirect_url).protocol)) return scriptAddress();
    return { type: 'answered', redirectUrl: data.redirect_url };
  }

  async listAllowedPrograms(): Promise<Array<AllowedProgram> | undefined> {
    const [grants, stored] = await Promise.all([this.supabase.auth.oauth.listGrants(), this.#readAllowedPrograms()]);
    if (!stored) return undefined;
    if (grants.error || !grants.data) {
      log.error('The connected programs could not be read.', { err: grants.error });
      return undefined;
    }
    return grants.data.map(({ client }) => {
      const choice = stored.find(({ client_id: id }) => id === client.id);
      const access = choice
        ? { projects: choice.projects, canChange: choice.can_change, mustAllowAgain: choice.must_allow_again }
        : null;
      return { id: client.id, name: client.name, access };
    });
  }

  /** The stored choice goes first, which ends the program's access with its next request, and then its sessions. */
  async removeProgram(programId: string): Promise<boolean> {
    if (!(await this.#removeAllowedProgram(programId))) return false;
    const { error } = await this.supabase.auth.oauth.revokeGrant({ clientId: programId });
    if (error) log.error('A connected program could not be removed.', { err: error });
    return !error;
  }

  async countProgramCall(): Promise<boolean | undefined> {
    const { data, error } = await this.supabase.rpc('count_program_call');
    if (!error) return data;
    if (isRefusal(error, 'forbidden')) return undefined;
    throw new Error(`count_program_call: ${error.code}`);
  }

  /** What the caller lets every program reach, or `undefined` when it could not be read. */
  async #readAllowedPrograms(): Promise<z.infer<typeof AllowedProgramsSchema> | undefined> {
    const { data, error } = await this.supabase.rpc('list_allowed_programs');
    if (error) {
      log.error('The allowed programs could not be read.', { call: 'list_allowed_programs', code: error.code });
      return undefined;
    }
    const parsed = AllowedProgramsSchema.safeParse(data);
    if (parsed.success) return parsed.data;
    reportAnswerMismatch('The allowed programs did not match their schema.', 'list_allowed_programs', parsed.error);
    return undefined;
  }

  /** Store what a program may reach, replacing an earlier choice, and tell whether it was stored. */
  async #storeAllowedProgram(
    programId: string,
    projectIds: ReadonlyArray<string>,
    canChange: boolean
  ): Promise<boolean> {
    const { error } = await this.supabase.rpc('allow_program', {
      p_client_id: programId,
      p_project_ids: [...projectIds],
      p_can_change: canChange
    });
    if (error) log.error("A program's access could not be stored.", { call: 'allow_program', code: error.code });
    return !error;
  }

  /** Remove what a program may reach, which ends its access with its next request, and tell whether it was removed. */
  async #removeAllowedProgram(programId: string): Promise<boolean> {
    const { error } = await this.supabase.rpc('remove_allowed_program', { p_client_id: programId });
    if (error)
      log.error("A program's access could not be removed.", { call: 'remove_allowed_program', code: error.code });
    return !error;
  }
}

/** The schemes of addresses a browser runs or shows as this site's own content. The page goes to the address an answer is sent to, which the program chose. */
const SCRIPT_SCHEMES: ReadonlySet<string> = new Set(['javascript:', 'data:', 'vbscript:', 'blob:']);

function scriptAddress(): { type: 'failed' } {
  log.warn('A program asked for its answer at an address that is a script.');
  return { type: 'failed' };
}

/** The caller sends the user back to the program, not Auth's client. */
const ANSWER_OPTIONS = { skipBrowserRedirect: true };

/** Tell a request Auth does not know, or no longer takes, from a call that failed, which is logged. */
function unansweredOutcome(error: AuthError | null, message: string): { type: 'gone' } | { type: 'failed' } {
  if (error?.status === 400 || error?.status === 404) return { type: 'gone' };
  log.error(message, { err: error });
  return { type: 'failed' };
}
