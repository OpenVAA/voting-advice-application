import type { CommandResult } from '#lib/commands/index.ts';

/** Why a Command of the Admin App did not do what it was asked: the user may not do it, the payload was refused, or anything else. */
export type ActionRefusal = 'forbidden' | 'invalid' | 'failed';

/**
 * Classify the result of a Command that did not succeed, by the statuses its failures answer with.
 * @param result - The Command's result.
 * @returns `forbidden` for a failure with the status 401 or 403, `invalid` for one with 400, and `failed` for any other result.
 */
export function actionRefusal(result: { type: string; status?: number }): ActionRefusal {
  if (result.type !== 'failure') return 'failed';
  if (result.status === 401 || result.status === 403) return 'forbidden';
  return result.status === 400 ? 'invalid' : 'failed';
}

/** The reasons that the data of a failure can give: `unknown` for data of no known type. */
type ReasonOf<TData> = TData extends { reason: infer TReason } ? TReason : unknown extends TData ? unknown : never;

/**
 * The reason a Command gave for refusing what it was asked.
 * @param result - The Command's result.
 * @returns The reason, or `undefined` for a failure that gives none and for any other result.
 */
export function refusalReason<TFailure>(result: CommandResult<unknown, TFailure>): ReasonOf<TFailure> | undefined {
  return result.type === 'failure' ? (result.data as { reason?: ReasonOf<TFailure> }).reason : undefined;
}
