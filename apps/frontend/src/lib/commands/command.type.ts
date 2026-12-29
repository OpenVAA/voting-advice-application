import type { z } from 'zod';

/**
 * What a Command does to stored data, which tells a program's client how careful to be: `read` changes nothing, `change` creates or edits, `delete` removes what cannot be brought back, and `send` reaches people outside the app.
 */
export type CommandEffect = 'read' | 'change' | 'delete' | 'send';

/** Whether a connected program may be given a Command as a tool, and if not, why. */
export type ProgramUse = { tool: true } | { tool: false; reason: string };

/**
 * One thing a person can do in an app, apart from how it is asked for. The page, the server and a tool of a connected program all use the same definition.
 */
export interface CommandDefinition<TPayload extends z.ZodType = z.ZodType> {
  /** What the Command does, in one English sentence, as a tool describes it. */
  description: string;
  /** What it is given. The caller's type and the server's check are both this schema. */
  payload: TPayload;
  effect: CommandEffect;
  /** Without it, the Command is no program's tool. A Command of the Admin App always states it. */
  programUse?: ProgramUse;
  /** Whether the payload may be larger than the server's ordinary limit, as an import or an image is. @default false */
  large?: boolean;
}

/** The Commands of an app by name. */
export type CommandRegistry = Readonly<Record<string, CommandDefinition>>;

/** What a caller gives a Command. */
export type CommandPayload<TCommand extends CommandDefinition> = z.input<TCommand['payload']>;

/** A payload as the Command's handler gets it, once its schema has read it. */
export type CommandInput<TCommand extends CommandDefinition> = z.output<TCommand['payload']>;

/** The data of a reply: a code under `type`, with what belongs to it. */
export type CommandData = Record<string, unknown>;

/**
 * What a Command answers, whoever asked: `success` or `failure` with the data its handler gave, or `error` when it was not answered at all.
 */
export type CommandResult<TSuccess = CommandData, TFailure = CommandData> =
  | { type: 'success'; status: number; data: TSuccess }
  | { type: 'failure'; status: number; data: TFailure }
  | { type: 'error'; status?: number; error: App.Error };

/** The data a Command answered, as a page shows the last reply: a success's or a failure's. */
export type CommandReply<TCaller extends (...args: never) => Promise<CommandResult<unknown, unknown>>> = Exclude<
  Awaited<ReturnType<TCaller>>,
  { type: 'error' }
>['data'];

/** A Command as a page calls it. */
export type CommandCaller<TCommand extends CommandDefinition, TResult = CommandResult> = (
  payload: CommandPayload<TCommand>
) => Promise<TResult>;

/** The callers of an app's Commands, as its context holds them. `TResults` has each Command's own result. */
export type CommandCallers<
  TRegistry extends CommandRegistry,
  TResults extends { [K in keyof TRegistry]: unknown } = { [K in keyof TRegistry]: CommandResult }
> = {
  readonly [K in keyof TRegistry]: CommandCaller<TRegistry[K], TResults[K]>;
};

/** Carries a Command to where it runs, and its result back. */
export type CommandTransport = (name: string, payload: unknown) => Promise<CommandResult>;
