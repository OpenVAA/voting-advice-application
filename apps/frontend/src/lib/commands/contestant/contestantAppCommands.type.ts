import type { CommandCallers } from '#lib/commands/index.ts';
import type { HandlerResult } from '#lib/server/commands/command.type.ts';
import type { ContestantAppCommandHandlers } from '#lib/server/commands/contestant/index.ts';
import type { CONTESTANT_APP_COMMANDS } from './index';

/** The Contestant App's Commands as its context holds them: each takes the payload of its schema and answers what its handler does. */
export type ContestantAppCommands = CommandCallers<
  typeof CONTESTANT_APP_COMMANDS,
  { [K in keyof ContestantAppCommandHandlers]: HandlerResult<ContestantAppCommandHandlers[K]> }
>;
