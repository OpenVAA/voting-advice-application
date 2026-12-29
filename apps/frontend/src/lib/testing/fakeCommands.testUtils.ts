import { commandError, createCommandCallers } from '#lib/commands/commandCallers.ts';
import type { AdminCommands } from '#lib/commands/admin/adminCommands.type.ts';
import type { CommandResult } from '#lib/commands/index.ts';

/** Answers a Command by its name and payload, as a `vi.fn` does in a test. */
export type FakeCommandRun = (name: string, payload: unknown) => unknown;

/**
 * The Admin App's Commands for a test of what calls them: every Command goes to one fake, which sees the name and the payload.
 * @param run - Answers each call. An answer of `undefined`, as an unset `vi.fn` gives, is {@link UNANSWERED}.
 */
export function fakeAdminCommands(run: FakeCommandRun): AdminCommands {
  return createCommandCallers<AdminCommands>(
    async (name, payload) => ((await run(name, payload)) as CommandResult | undefined) ?? UNANSWERED
  );
}

/** The answer of a Command that was not answered. */
export const UNANSWERED = commandError();
