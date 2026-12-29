import type { ActionFailure } from '@sveltejs/kit';
import type { CommandDefinition, CommandInput, CommandRegistry, CommandResult } from '#lib/commands/index.ts';

/**
 * What carries a Command out. It works with its context alone and is never given a database client, so a page's call and a program's tool run the same code.
 * It answers the data of a success, or `fail(status, data)`.
 */
export type CommandHandler<TCommand extends CommandDefinition, TContext, TReply = unknown> = (
  context: TContext,
  payload: CommandInput<TCommand>
) => Promise<TReply>;

/** The handlers of an app's Commands. */
export type CommandHandlers<TRegistry extends CommandRegistry, TContext> = {
  readonly [K in keyof TRegistry]: CommandHandler<TRegistry[K], TContext>;
};

/** The refusal of a payload its schema does not take, naming what is wrong with it. */
export type MalformedPayload = {
  type: 'error';
  error: string;
  issues: ReadonlyArray<{ path: string; message: string }>;
};

/** The result of a handler as its caller gets it, with the refusals the runner itself gives. */
export type HandlerResult<THandler> = THandler extends (...args: never) => Promise<infer TReply>
  ? CommandResult<
      Exclude<TReply, ActionFailure<unknown>>,
      FailureData<TReply> | { type: 'error'; error: string; issues?: MalformedPayload['issues'] }
    >
  : never;

type FailureData<TReply> = TReply extends ActionFailure<infer TData> ? TData : never;
