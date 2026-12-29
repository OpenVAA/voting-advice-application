import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { ADMIN_COMMANDS } from '#lib/commands/admin/index.ts';
import { forbidden } from '#lib/server/admin/actionFailures.ts';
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
  request: { fetch: Fetch; locals: App.Locals; origin: string }
): Promise<CommandResult> {
  const denied = await requireAdminAction(request);
  if (denied) return commandResult(denied);
  const { fetch, locals, origin } = request;
  const context: AdminCommandContext = {
    writer: createAdminWriter(request),
    locales: projectLocales(),
    jobRequest: { fetch, locals },
    origin
  };
  return carryOut(name, context, await readPayload());
}

/** The Commands a connected program may be given as tools, by name. */
export type CommandForProgram = { name: AdminCommandName } & Pick<CommandDefinition, 'description' | 'effect'>;

/**
 * The Commands a connected program may be given as tools. A server for programs checks its own tools against them, so that a new Command is not forgotten there.
 */
export function listCommandsForPrograms(): Array<CommandForProgram> {
  return Object.entries<CommandDefinition>(ADMIN_COMMANDS)
    .filter(([, { programUse }]) => programUse?.tool)
    .map(([name, { description, effect }]) => ({
      name: name as AdminCommandName,
      description,
      effect
    }));
}

/**
 * Run a Command for a connected program, or for a user's own token. Only one that a program may be given and that changes nothing is run.
 * @param name - The Command.
 * @param payload - The payload as received.
 * @param context - What the Command works with, made for the caller and the project it names.
 * @returns The Command's result; a `failure` of 403 for a Command that is not run here.
 */
export async function runCommandForProgram(
  name: AdminCommandName,
  payload: unknown,
  context: AdminCommandContext
): Promise<CommandResult> {
  const { programUse, effect }: CommandDefinition = ADMIN_COMMANDS[name];
  if (!programUse?.tool || effect !== 'read') return commandResult(forbidden());
  return carryOut(name, context, payload);
}

/** The Commands that a connected program may preview and then have made. `commitImport` is one only for the import of a whole project. */
export const PREVIEWED_COMMANDS = ['commitImport', 'saveSettings'] as const satisfies ReadonlyArray<AdminCommandName>;

export type PreviewedCommandName = (typeof PREVIEWED_COMMANDS)[number];

/**
 * Run one of {@link PREVIEWED_COMMANDS} with a writer that previews what it writes.
 * @param name - The Command.
 * @param payload - The payload as received.
 * @param context - As in {@link runCommandForProgram}, its writer one that previews.
 * @returns The Command's result; a `failure` of 403 for one that is not previewed, among them an import of anything but a whole project, whose write the writer would not preview.
 */
export async function previewCommandForProgram(
  name: PreviewedCommandName,
  payload: unknown,
  context: AdminCommandContext
): Promise<CommandResult> {
  if (!PREVIEWED_COMMANDS.includes(name)) return commandResult(forbidden());
  if (name === 'commitImport' && (payload as { transfer?: unknown } | null | undefined)?.transfer !== 'project')
    return commandResult(forbidden());
  return carryOut(name, context, payload);
}

/**
 * A Command of the Admin App with what carries it out.
 * @param name - The Command.
 */
export function adminCommand(name: AdminCommandName) {
  return {
    name,
    definition: ADMIN_COMMANDS[name] as CommandDefinition,
    // reason: a name picks a definition and its own handler together, which the types of the two lookups cannot say
    handler: adminCommandHandlers[name] as CommandHandler<CommandDefinition, AdminCommandContext>
  };
}

function carryOut(name: AdminCommandName, context: AdminCommandContext, payload: unknown): Promise<CommandResult> {
  return runCommand(adminCommand(name), context, payload);
}
