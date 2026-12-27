import { log } from '@openvaa/app-shared';
import { fail, isActionFailure } from '@sveltejs/kit';
import { commandError } from '#lib/commands/commandCallers.ts';
import type { ActionFailure } from '@sveltejs/kit';
import type { CommandData, CommandDefinition, CommandResult } from '#lib/commands/index.ts';
import type { CommandHandler, MalformedPayload } from './command.type';

/**
 * Run a Command for a caller whose access has been checked: check the payload with the Command's schema, run its handler and give the result the form every caller gets.
 * @param command - The name, for the log, the definition and the handler.
 * @param context - What the handler works with, such as the caller's own writer.
 * @param payload - The payload as received.
 * @returns The handler's answer; a `failure` of 400 for a payload the schema does not take; an `error` of 500 when the handler threw, which is logged.
 */
export async function runCommand<TContext>(
  {
    name,
    definition,
    handler
  }: { name: string; definition: CommandDefinition; handler: CommandHandler<CommandDefinition, TContext> },
  context: TContext,
  payload: unknown
): Promise<CommandResult> {
  const parsed = definition.payload.safeParse(payload);
  if (!parsed.success) {
    const issues = parsed.error.issues.map(({ path, message }) => ({ path: path.join('.'), message }));
    return commandResult(fail(400, { type: 'error', error: 'Invalid input', issues } satisfies MalformedPayload));
  }
  try {
    return commandResult(await handler(context, parsed.data));
  } catch (err) {
    log.error('A Command did not complete.', { command: name, err });
    return commandError(500);
  }
}

/**
 * The result of what a handler answered.
 * @param reply - The data of a success, or a `fail`.
 */
export function commandResult(reply: ActionFailure<unknown>): Extract<CommandResult, { type: 'failure' }>;
export function commandResult(reply: unknown): CommandResult;
export function commandResult(reply: unknown): CommandResult {
  return isActionFailure(reply)
    ? { type: 'failure', status: reply.status, data: (reply.data ?? {}) as unknown as CommandData }
    : { type: 'success', status: 200, data: (reply ?? {}) as CommandData };
}
