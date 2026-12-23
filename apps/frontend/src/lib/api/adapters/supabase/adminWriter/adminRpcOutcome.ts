import { log } from '@openvaa/app-shared';
import { reportAnswerMismatch } from '../utils/parseOutcome';
import { isRefusal } from '../utils/refusalCodes';
import type { z } from 'zod';
import type { RefusalKey } from '../utils/refusalCodes';

/** The event name of a `contestant-admin` answer or an admin RPC reply that did not match its schema. The call goes in the record's `column`. */
const ADMIN_ANSWER_PARSE_FAILURE_MESSAGE = 'An admin contestant answer did not match its schema.';

/** The event name of an admin write RPC that failed or replied out of shape. The RPC and the SQLSTATE go in the attributes. */
const ADMIN_RPC_FAILURE_MESSAGE = 'An admin contestant write did not complete.';

/** The refusals every admin write RPC can answer besides its own. */
export type AdminRpcRefusal = { type: 'forbidden' } | { type: 'invalid' } | { type: 'failure' };

/** The outcome type each database refusal an admin write tells apart is answered with. */
const REFUSAL_OUTCOMES = {
  rowChanged: 'changed',
  answersInvalidated: 'answersInvalidated',
  questionSetChanged: 'stale',
  referenced: 'notEmpty',
  notFound: 'not-found',
  ownAuthority: 'own-authority',
  duplicate: 'duplicate',
  forbidden: 'forbidden',
  invalid: 'invalid',
  checkViolation: 'invalid'
} as const satisfies Partial<Record<RefusalKey, string>>;

/** A refusal an admin write can answer with an outcome of its own. */
export type OutcomeRefusalKey = keyof typeof REFUSAL_OUTCOMES;

/** The outcome type a refusal is answered with. */
export type RefusalType<TKey extends OutcomeRefusalKey> = (typeof REFUSAL_OUTCOMES)[TKey];

/**
 * The outcome a failed admin write's SQLSTATE means, among the refusals the write accepts.
 * @param error - The write's error.
 * @param accepted - The refusals the write answers with an outcome of their own.
 * @returns The outcome of the accepted refusal the code names, or a failure for any other code.
 */
export function rpcRefusalOf<TKey extends OutcomeRefusalKey>(
  error: { code?: string },
  accepted: ReadonlyArray<TKey>
): { type: RefusalType<TKey> } | { type: 'failure' } {
  const refusal = accepted.find((key) => isRefusal(error, key));
  return refusal === undefined ? { type: 'failure' } : { type: REFUSAL_OUTCOMES[refusal] };
}

/** Log a failed admin write by the call and the SQLSTATE alone, never a value it carried. */
export function reportRpcFailure(call: string, code: string | undefined): void {
  log.warn(ADMIN_RPC_FAILURE_MESSAGE, { call, code });
}

/**
 * Record an answer that did not match its schema, by the call, the refused paths and the names of unrecognised keys alone, and answer the failure.
 * @param call - The `contestant-admin` operation or the RPC the answer came from.
 * @param error - The zod error.
 * @returns The failure arm.
 */
export function reportAnswerFailure(call: string, error: z.ZodError): { type: 'failure' } {
  return reportAnswerMismatch(ADMIN_ANSWER_PARSE_FAILURE_MESSAGE, call, error);
}
