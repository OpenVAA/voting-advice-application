import { log } from '@openvaa/app-shared';
import { commandError } from '#lib/commands/commandCallers.ts';
import type { CommandData, CommandInput, CommandRegistry, CommandTransport } from '#lib/commands/command.type.ts';

const REFUSED = Symbol('refused');

/** A handler's refusal of a Command it was given a well-formed payload for. */
export type LocalRefusal<TData extends CommandData = CommandData> = {
  readonly [REFUSED]: true;
  readonly status: number;
  readonly data: TData;
};

/**
 * Refuses a Command in a local handler, as `fail` does on the server.
 * @param data - The data of the failure: a code under `type`, with what belongs to it.
 * @param status - @default 409
 */
export function refuse<TData extends CommandData>(data: TData, status = 409): LocalRefusal<TData> {
  return { [REFUSED]: true, status, data };
}

/** What carries a Command out in the browser: it answers the data of a success, or `refuse(data)`. */
export type LocalCommandHandlers<TRegistry extends CommandRegistry, TContext> = {
  readonly [K in keyof TRegistry]: (
    context: TContext,
    payload: CommandInput<TRegistry[K]>
  ) => CommandData | LocalRefusal | void | Promise<CommandData | LocalRefusal | void>;
};

/**
 * A transport that runs each Command where the user's data is, in the browser, and answers in the form the server's runner does: a `failure` of 400 for a payload the schema does not take, the handler's own refusal, or an `error` of 500 when the handler threw, which is logged.
 * @param registry - The app's Commands that run in the browser.
 * @param handlers - What carries each of them out.
 * @param context - What the handlers work with, read at each call.
 */
export function localTransport<TRegistry extends CommandRegistry, TContext>(
  registry: TRegistry,
  handlers: LocalCommandHandlers<TRegistry, TContext>,
  context: () => TContext
): CommandTransport {
  return async (name, payload) => {
    if (!Object.hasOwn(registry, name)) return commandError(404);
    const parsed = registry[name].payload.safeParse(payload);
    if (!parsed.success) {
      const issues = parsed.error.issues.map(({ path, message }) => ({ path: path.join('.'), message }));
      return { type: 'failure', status: 400, data: { type: 'error', error: 'Invalid input', issues } };
    }
    try {
      const reply = await handlers[name](context(), parsed.data as never);
      return isRefusal(reply)
        ? { type: 'failure', status: reply.status, data: reply.data }
        : { type: 'success', status: 200, data: reply ?? {} };
    } catch (err) {
      log.error('A Command did not complete.', { command: name, err });
      return commandError(500);
    }
  };
}

function isRefusal(reply: unknown): reply is LocalRefusal {
  return typeof reply === 'object' && reply !== null && REFUSED in reply;
}
