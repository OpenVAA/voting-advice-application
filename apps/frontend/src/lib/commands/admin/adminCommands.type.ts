import type { CommandCallers } from '#lib/commands/index.ts';
import type { AdminCommandHandlers } from '#lib/server/commands/admin/index.ts';
import type { HandlerResult } from '#lib/server/commands/command.type.ts';
import type { ADMIN_COMMANDS } from './index';

/** The Admin App's Commands as its context holds them: each takes the payload of its schema and answers what its handler does. */
export type AdminCommands = CommandCallers<
  typeof ADMIN_COMMANDS,
  { [K in keyof AdminCommandHandlers]: HandlerResult<AdminCommandHandlers[K]> }
>;
