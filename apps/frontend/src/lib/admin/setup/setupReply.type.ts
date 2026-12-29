import type { AdminCommands } from '#lib/commands/admin/adminCommands.type.ts';
import type { CommandReply } from '#lib/commands/index.ts';

/** What the last save of the wizard answered. */
export type SetupReply = CommandReply<AdminCommands['setUpProject']>;
