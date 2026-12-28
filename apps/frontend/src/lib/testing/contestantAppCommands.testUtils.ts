import { z } from 'zod';
import { createCommandCallers } from '#lib/commands/index.ts';
import { contestantAppCommand } from '#lib/server/commands/contestant/index.ts';
import { runCommand } from '#lib/server/commands/runCommand.ts';
import type { ContestantAppCommands } from '#lib/commands/contestant/contestantAppCommands.type.ts';
import type { CommandTransport } from '#lib/commands/index.ts';
import type { ContestantAppCommandContext } from '#lib/server/commands/contestant/contestantAppCommandContext.type.ts';
import type { ContestantAppCommandName } from '#lib/server/commands/contestant/index.ts';

/**
 * Carries the Commands of the Contestant App out in the test itself, as the server does for a signed-in user. Payloads reach the handlers unchecked, so a test may name its rows as it likes.
 * @param writerOf - Answers the methods of the writer they call, read at each call.
 */
export function testContestantAppTransport(writerOf: () => unknown): CommandTransport {
  return (name, payload) => {
    const command = contestantAppCommand(name as ContestantAppCommandName);
    const context = { writer: writerOf() as ContestantAppCommandContext['writer'] };
    return runCommand({ ...command, definition: { ...command.definition, payload: z.any() } }, context, payload);
  };
}

/** The callers over {@link testContestantAppTransport}. */
export function testContestantAppCommands(writerOf: () => unknown): ContestantAppCommands {
  return createCommandCallers<ContestantAppCommands>(testContestantAppTransport(writerOf));
}
