import { error } from '@sveltejs/kit';
import { commandError } from '#lib/commands/commandCallers.ts';
import { forbidden } from '#lib/server/admin/actionFailures.ts';
import { programsSwitchedOn } from '#lib/server/admin/programsSwitchedOn.ts';
import { previewCommandForProgram, runCommandForProgram } from '#lib/server/commands/admin/index.ts';
import { commandResult } from '#lib/server/commands/runCommand.ts';
import { projectLocales } from '#lib/server/i18n/projectLocales.ts';
import { readProjectLocales } from '#lib/server/i18n/readProjectLocales.ts';
import { env } from '#lib/server/privateEnv.ts';
import { verifyAccessToken } from '#lib/supabase/verifiedToken.ts';
import { countProgramCall, readProgramProjects } from './adapters/supabase/utils/allowedPrograms';
import { applyProgramPreview, previewingClient } from './adapters/supabase/utils/programPreviews';
import { createAdminWriter, listCallerProjects } from './adminWriter';
import type { CommandData, CommandResult } from '#lib/commands/index.ts';
import type { AdminCommandContext } from '#lib/server/commands/admin/adminCommandContext.type.ts';
import type { AdminCommandName, PreviewedCommandName } from '#lib/server/commands/admin/index.ts';
import type { ProgramProject } from './adapters/supabase/utils/allowedPrograms';
import type { ApplyPreviewOutcome } from './adapters/supabase/utils/programPreviews';
import type { UserProjectsOutcome } from './adapters/supabase/utils/userProjects';
import type { AdminWriter } from './adminWriter';

export type { ApplyPreviewOutcome };

/**
 * What a preview of a change answers.
 * - `previewed`: the change is possible, has been undone, and is kept for an hour under `previewId`. `data` is what the Command answers once it is made.
 * - `unchanged`: there is nothing to change.
 * - `tooLarge`: the change is larger than the deployment lets a program make at once.
 * - `changesOpinions`: the change would alter or remove a stored answer to an opinion question, which no program may.
 * - `refused`: the change cannot be made, for the reason in `result`.
 */
export type PreviewOutcome =
  | { type: 'previewed'; previewId: string; data: CommandData }
  | { type: 'unchanged' }
  | { type: 'tooLarge' }
  | { type: 'changesOpinions' }
  | { type: 'refused'; result: PreviewRefusal };

/** What a Command answers when it did not do what it was asked. */
type PreviewRefusal = Exclude<CommandResult, { type: 'success' }>;

/**
 * The user a request's bearer token stands for. Everything it reads and writes is under that user's own permissions.
 */
export type BearerCaller = {
  userId: string;
  /** The program the token was issued to when the user allowed it, or `null` for a token of the user's own sign-in. */
  clientId: string | null;
  /** Every project the user's grants reach, with the permissions they hold there. For a program, those of them the user chose for it. */
  listProjects: () => Promise<UserProjectsOutcome>;
  /** The projects a program may be let into, or, for a program, those its user chose for it. One whose `programs_on` is false has connected programs switched off, and a program reaches nothing else of it. `undefined` when they could not be read. */
  listProgramProjects: () => Promise<Array<ProgramProject> | undefined>;
  /**
   * Run one of the Admin App's Commands in a project, as the user. Only those of `listCommandsForPrograms` that change nothing are run; any other is a `failure` of 403.
   */
  runCommand: (projectId: string, name: AdminCommandName, payload: unknown) => Promise<CommandResult>;
  /**
   * Try one of the Commands that a program may preview, and change nothing. `commitImport` is tried for a whole project alone. The program's newest preview in a project replaces the one before it. Only a program has previews; a user's own token is refused.
   */
  previewCommand: (projectId: string, name: PreviewedCommandName, payload: unknown) => Promise<PreviewOutcome>;
  /** Make a change that {@link previewCommand} previewed in the project, all of it or nothing. */
  applyPreview: (projectId: string, previewId: string) => Promise<ApplyPreviewOutcome>;
  /** An admin writer of one project, acting as the user. */
  createWriter: (projectId: string) => AdminWriter;
};

/**
 * Find out whom a request with an `Authorization: Bearer` header acts for. The request's cookies are not read.
 *
 * While `CONNECTED_PROGRAMS` is not `true`, the token of a program is not accepted; one of the user's own sign-in is.
 *
 * A program's token reaches only the projects its user chose, only by reading when the user chose so, and only the requests the database lists for programs (`private.program_request_kind`): `listProjects`, `listProgramProjects`, what `runCommand` reads, `readSettings`, `previewCommand` and `applyPreview`, and what `exportProject` and `previewProjectImport` do with the writer. Every other method of the writer fails for it, `importProject` included.
 * @param event - The request and its `fetch`.
 * @returns The caller, or `undefined` when the header is missing or its token is not accepted: answer such a request with 401.
 * @throws A 429 when the program has made as many calls in a minute as the deployment lets it.
 * @throws When the auth service could not be reached, so the endpoint answers 500 and not that the token is invalid.
 */
export async function readBearerCaller({
  request,
  fetch
}: {
  request: Request;
  fetch: typeof globalThis.fetch;
}): Promise<BearerCaller | undefined> {
  const token = /^Bearer +([A-Za-z0-9\-._~+/]+=*) *$/i.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) return undefined;
  const verified = await verifyAccessToken(token, { programSecret: env.CONNECTED_PROGRAMS_SECRET?.trim() });
  if (!verified) return undefined;
  const { client, userId, clientId } = verified;
  if (clientId !== null && !programsSwitchedOn()) return undefined;
  if (clientId !== null) {
    const admitted = await countProgramCall(client);
    if (admitted === undefined) return undefined;
    if (!admitted) error(429);
  }

  function createWriter(projectId: string): AdminWriter {
    return createAdminWriter({ fetch, client, projectId });
  }

  function contextOf(projectId: string, locales: Array<string>, writer = createWriter(projectId)): AdminCommandContext {
    return {
      writer,
      locales,
      fetch,
      locals: { supabase: client, projectId },
      origin: new URL(request.url).origin
    };
  }

  return {
    userId,
    clientId,
    listProjects: () => listCallerProjects({ locals: { supabase: client } }),
    listProgramProjects: () => readProgramProjects(client),
    runCommand: async (projectId, name, payload) => {
      const locales = await readProjectLocales(projectId);
      if (!locales) return commandError(500);
      return runCommandForProgram(name, payload, contextOf(projectId, locales));
    },
    previewCommand: async (projectId, name, payload) => {
      if (clientId === null) return { type: 'refused', result: commandResult(forbidden()) };
      const locales = await readProjectLocales(projectId);
      if (!locales) return { type: 'refused', result: commandError(500) };
      const { client: previewing, preview } = previewingClient(client);
      const writer = createAdminWriter({ fetch, client: previewing, projectId });
      const result = await previewCommandForProgram(name, payload, contextOf(projectId, locales, writer));
      const { latest } = preview;
      if (latest && latest.type !== 'saved') return latest;
      if (result.type !== 'success') return isNothing(result) ? { type: 'unchanged' } : { type: 'refused', result };
      return latest ? { type: 'previewed', previewId: latest.id, data: result.data } : { type: 'unchanged' };
    },
    applyPreview: async (projectId, previewId) => {
      const outcome = await applyProgramPreview(client, projectId, previewId);
      if (outcome.type === 'applied' && outcome.languages) projectLocales.forget(projectId);
      return outcome;
    },
    createWriter
  };
}

/** Whether an import was refused because it would change nothing. */
function isNothing(result: PreviewRefusal): boolean {
  return result.type === 'failure' && result.data.type === 'nothing';
}
