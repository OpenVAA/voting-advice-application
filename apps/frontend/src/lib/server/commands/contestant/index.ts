import { fail } from '@sveltejs/kit';
import { createDataWriter } from '#lib/api/dataWriter.ts';
import { CONTESTANT_APP_COMMANDS } from '#lib/commands/contestant/index.ts';
import { entityCommands } from './entities';
import { userCommands } from './user';
import { commandResult, runCommand } from '../runCommand';
import type { CommandDefinition, CommandResult } from '#lib/commands/index.ts';
import type { CommandHandler } from '../command.type';
import type { ContestantAppCommandContext } from './contestantAppCommandContext.type';

/** What carries out each Command of the Contestant App. */
export const contestantAppCommandHandlers = { ...entityCommands, ...userCommands };

export type ContestantAppCommandHandlers = typeof contestantAppCommandHandlers;

/** The name of a Command of the Contestant App. */
export type ContestantAppCommandName = keyof typeof CONTESTANT_APP_COMMANDS;

/**
 * The Command a caller names.
 * @param name - The name as received.
 * @returns The name, or `undefined` when the Contestant App has no such Command.
 */
export function contestantAppCommandOf(name: string): ContestantAppCommandName | undefined {
  return Object.hasOwn(CONTESTANT_APP_COMMANDS, name) ? (name as ContestantAppCommandName) : undefined;
}

/**
 * Run a Command of the Contestant App for a request's user. A request with no verified session is refused before the payload is read; what the user may change is the database's to decide.
 * @param name - The Command.
 * @param readPayload - Reads the payload.
 * @param request - The request's `fetch` and `locals`.
 */
export async function runContestantAppCommand(
  name: ContestantAppCommandName,
  readPayload: () => Promise<unknown>,
  request: { fetch: Fetch; locals: App.Locals }
): Promise<CommandResult> {
  const { user } = await request.locals.safeGetSession();
  if (!user) return commandResult(fail(401, { type: 'error', error: 'Authentication required' }));
  return runCommand(contestantAppCommand(name), { writer: createDataWriter(request) }, await readPayload());
}

/**
 * A Command of the Contestant App with what carries it out.
 * @param name - The Command.
 */
export function contestantAppCommand(name: ContestantAppCommandName) {
  return {
    name,
    definition: CONTESTANT_APP_COMMANDS[name] as CommandDefinition,
    // reason: a name picks a definition and its own handler together, which the types of the two lookups cannot say
    handler: contestantAppCommandHandlers[name] as CommandHandler<CommandDefinition, ContestantAppCommandContext>
  };
}
