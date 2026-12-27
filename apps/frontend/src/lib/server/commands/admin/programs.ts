import { fail } from '@sveltejs/kit';
import { allowProgram, denyProgram, readProgramRequest, removeConnectedProgram } from '#lib/api/connectedPrograms.ts';
import { programsSwitchedOn } from '#lib/server/admin/programsSwitchedOn.ts';
import type { ProgramAnswer } from '#lib/api/connectedPrograms.ts';
import type { PROGRAM_COMMANDS } from '#lib/commands/admin/programs.ts';
import type { CommandHandlers } from '../command.type';
import type { AdminCommandContext } from './adminCommandContext.type';

/**
 * The Commands by which an administrator decides which programs may act for them.
 *
 * - `allowProgram` and `denyProgram`: `{ type: 'answered', redirectUrl }`, the address that takes the answer to the program; `fail(410, { type: 'gone' })` when the request is no longer there, or `fail(503, { type: 'failed' })`.
 * - `removeProgram`: `{ type: 'removed' }`, or `fail(500, { type: 'failed' })`.
 *
 * Each answers `fail(404, { type: 'off' })` unless the deployment lets programs in.
 */
export const programCommands = {
  allowProgram: async ({ locals }, { authorizationId, projectIds, canChange }) => {
    if (!programsSwitchedOn()) return off();
    const request = await readProgramRequest(locals, authorizationId);
    return answerOf(
      request.type === 'request' ? await allowProgram(locals, request, { projectIds, canChange }) : request
    );
  },

  denyProgram: async ({ locals }, { authorizationId }) =>
    programsSwitchedOn() ? answerOf(await denyProgram(locals, authorizationId)) : off(),

  removeProgram: async ({ locals }, { id }) => {
    if (!programsSwitchedOn()) return off();
    return (await removeConnectedProgram(locals, id))
      ? { type: 'removed' as const }
      : fail(500, { type: 'failed' as const });
  }
} satisfies CommandHandlers<typeof PROGRAM_COMMANDS, AdminCommandContext>;

function answerOf(answer: ProgramAnswer) {
  switch (answer.type) {
    case 'answered':
      return { type: 'answered' as const, redirectUrl: answer.redirectUrl };
    case 'gone':
      return fail(410, { type: 'gone' as const });
    case 'failed':
      return fail(503, { type: 'failed' as const });
  }
}

function off() {
  return fail(404, { type: 'off' as const });
}
