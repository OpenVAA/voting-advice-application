import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { ADMIN_COMMANDS } from '#lib/commands/admin/index.ts';
import { requireAdminAction } from '#lib/server/admin/requireAdminAction.ts';
import { brandingCommands } from './branding';
import { collectionCommands } from './collections';
import { contestantCommands } from './contestants';
import { jobCommands } from './jobs';
import { mailingCommands } from './mailings';
import { nominationReviewCommands } from './nominationReview';
import { programCommands } from './programs';
import { questionCommands } from './questions';
import { settingsCommands } from './settings';
import { supportCommands } from './support';
import { textCommands } from './texts';
import { transferCommands } from './transfers';
import { commandResult, runCommand } from '../runCommand';
import type { CommandDefinition, CommandResult } from '#lib/commands/index.ts';
import type { CommandHandler } from '../command.type';
import type { AdminCommandContext } from './adminCommandContext.type';

/** What carries out each Command of the Admin App. */
export const adminCommandHandlers = {
  ...brandingCommands,
  ...collectionCommands,
  ...contestantCommands,
  ...jobCommands,
  ...mailingCommands,
  ...nominationReviewCommands,
  ...programCommands,
  ...questionCommands,
  ...settingsCommands,
  ...supportCommands,
  ...textCommands,
  ...transferCommands
};

export type AdminCommandHandlers = typeof adminCommandHandlers;

/** The name of a Command of the Admin App. */
export type AdminCommandName = keyof typeof ADMIN_COMMANDS;

/**
 * The Command a caller names.
 * @param name - The name as received.
 * @returns The name, or `undefined` when the Admin App has no such Command.
 */
export function adminCommandOf(name: string): AdminCommandName | undefined {
  return Object.hasOwn(ADMIN_COMMANDS, name) ? (name as AdminCommandName) : undefined;
}

/**
 * Run a Command of the Admin App for a request's user. The admin gate runs before the payload is read, and the Command itself as the admin, so the database decides what it may do.
 * @param name - The Command.
 * @param readPayload - Reads the payload.
 * @param request - The request's `fetch` and `locals`, and the origin the admin is on.
 */
export async function runAdminCommand(
  name: AdminCommandName,
  readPayload: () => Promise<unknown>,
  request: Omit<AdminCommandContext, 'writer'>
): Promise<CommandResult> {
  const denied = await requireAdminAction(request);
  if (denied) return commandResult(denied);
  const command = {
    name,
    definition: ADMIN_COMMANDS[name] as CommandDefinition,
    // reason: a name picks a definition and its own handler together, which the types of the two lookups cannot say
    handler: adminCommandHandlers[name] as CommandHandler<CommandDefinition, AdminCommandContext>
  };
  return runCommand(command, { ...request, writer: createAdminWriter(request) }, await readPayload());
}
