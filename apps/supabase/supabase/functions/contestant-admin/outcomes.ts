/**
 * The outcomes every operation of contestant-admin shares: a refusal the database answered, and the internal error.
 *
 * Pure, as `operations.ts` is.
 */

import { CONTESTANT_ADMIN_REFUSALS } from './contract.ts';
import { say } from '../_shared/failureDetail.ts';
import { isPlainObject } from '../_shared/guards.ts';
import type { ContestantAdminErrorBody, ContestantAdminRefusal } from './contract.ts';
import type { ContestantAdminDeps, ContestantAdminOutcome } from './operations.ts';

/** The body of the internal error. */
export const INTERNAL: ContestantAdminErrorBody = Object.freeze({ error: 'internal' });

/**
 * The outcome of an answer that carries a refusal.
 *
 * @param answer - The database's answer, of any shape
 * @param deps - The effects, for the log line of an unknown refusal
 * @param operation - The operation, named in that log line
 * @returns `undefined` when the answer carries no `refused` key, `{ ok: false, refused }` for a reason of the closed set, and the internal error for any other value
 */
export function refusedOutcome(
  answer: unknown,
  deps: ContestantAdminDeps,
  operation: string
): ContestantAdminOutcome | undefined {
  if (!isPlainObject(answer) || !Object.hasOwn(answer, 'refused')) return undefined;
  const { refused } = answer;
  return typeof refused === 'string' && (CONTESTANT_ADMIN_REFUSALS as ReadonlyArray<string>).includes(refused)
    ? { ok: false, refused: refused as ContestantAdminRefusal }
    : unexpectedAnswer(deps, operation);
}

/** The internal error for an answer of another shape than the operation reads, which is logged by the operation alone. */
export function unexpectedAnswer(deps: ContestantAdminDeps, operation: string): ContestantAdminErrorBody {
  say(deps, `the database answered the ${operation} operation in an unknown shape`);
  return { ...INTERNAL };
}
