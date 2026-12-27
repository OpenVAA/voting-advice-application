import { vi } from 'vitest';
import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { adminCommand } from '#lib/server/commands/admin/index.ts';
import { runCommand } from '#lib/server/commands/runCommand.ts';
import type { CommandResult } from '#lib/commands/index.ts';
import type { AdminCommandContext } from '#lib/server/commands/admin/adminCommandContext.type.ts';
import type { AdminCommandName } from '#lib/server/commands/admin/index.ts';

/** What a test gives a Command: the methods of the writer it calls, and the rest of the context when its handler reads it. */
type TestContext = { writer?: object } & Partial<Omit<AdminCommandContext, 'writer'>>;

/**
 * Run a Command of the Admin App as the server does for a caller past the admin gate, so its payload is checked with its schema.
 * @param name - The Command.
 * @param payload - The payload, of any shape.
 * @param context - What the handler works with.
 */
export function runTestCommand(
  name: AdminCommandName,
  payload: unknown,
  { writer = {}, ...rest }: TestContext = {}
): Promise<CommandResult> {
  const context = {
    fetch: vi.fn() as unknown as Fetch,
    locals: {} as App.Locals,
    origin: 'http://localhost',
    locales: projectLocales(),
    ...rest,
    writer: writer as AdminCommandContext['writer']
  };
  return runCommand(adminCommand(name), context, payload);
}
