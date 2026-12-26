import { log } from '@openvaa/app-shared';
import { reportAnswerMismatch } from '../utils/parseOutcome';
import { isRefusal } from '../utils/refusalCodes';
import type { z } from 'zod';
import type { RefusalKey } from '../utils/refusalCodes';

/** The event name of an admin reply, of an Edge Function or an RPC, that did not match its schema. The call goes in the record's `column`. */
const ADMIN_ANSWER_PARSE_FAILURE_MESSAGE = 'An admin answer did not match its schema.';

/** The event name of an admin write RPC that failed or replied out of shape. The RPC and the SQLSTATE go in the attributes. */
const ADMIN_RPC_FAILURE_MESSAGE = 'An admin write did not complete.';

/** The refusals every admin write RPC can answer besides its own. */
export type AdminRpcRefusal = { type: 'forbidden' } | { type: 'invalid' } | { type: 'failure' };

/** The outcome of a version-guarded write: saved with the row's new version, refused because the row changed since it was read, refused for the caller, or failed. */
export type VersionedWriteOutcome =
  { type: 'saved'; version: string } | { type: 'changed' } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of deleting a row. `not-found`: no such row is visible to the caller in this project. */
export type DeleteOutcome = { type: 'deleted' } | { type: 'not-found' } | { type: 'forbidden' } | { type: 'failure' };

/** The refusals of a value the database does not take: a trigger's own check, a check constraint and an argument check. */
const INVALID_VALUE_REFUSALS: ReadonlyArray<RefusalKey> = ['raised', 'checkViolation', 'invalid'];

/** The outcome type each database refusal an admin write tells apart is answered with. */
const REFUSAL_OUTCOMES = {
  rowChanged: 'changed',
  answersInvalidated: 'answersInvalidated',
  questionSetChanged: 'stale',
  referenced: 'inUse',
  parentCycle: 'cycle',
  nominationsContradict: 'nominations',
  notFound: 'not-found',
  parentRequired: 'parent-required',
  shapeRefused: 'shape',
  listedUnder: 'listed',
  modeNotAllowed: 'mode',
  parentUnconfirmed: 'parent-unconfirmed',
  confirmedUnder: 'confirmed-under',
  ownAuthority: 'own-authority',
  primaryHost: 'primary-host',
  projectLimit: 'project-limit',
  archivedLimit: 'archived-limit',
  featureNotAllowed: 'feature-not-allowed',
  keyReused: 'key-reused',
  contestantLimit: 'contestant-limit',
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

/**
 * The outcome of a version-guarded table write: the version the row now holds, or the refusal its SQLSTATE names.
 * @param call - The table and operation, for the failure record.
 * @param error - The write's error.
 * @param data - The written row's `updated_at`, or null when no row was written. A value that is not a string is a failure.
 * @returns `saved`, `changed`, `forbidden` or a failure.
 */
export function versionedWriteOutcome(
  call: string,
  error: { code?: string } | null,
  data: { updated_at: unknown } | null
): VersionedWriteOutcome {
  if (error) {
    const refusal = rpcRefusalOf(error, ['rowChanged', 'forbidden']);
    if (refusal.type !== 'changed') reportRpcFailure(call, error.code);
    return refusal;
  }
  if (data == null) {
    reportRpcFailure(call, 'no-row');
    return { type: 'failure' };
  }
  if (typeof data.updated_at !== 'string') {
    reportRpcFailure(call, 'reply');
    return { type: 'failure' };
  }
  return { type: 'saved', version: data.updated_at };
}

/** Whether a write was refused for a value the database does not take, told by its SQLSTATE alone. */
export function isInvalidValue(error: { code?: string }): boolean {
  return INVALID_VALUE_REFUSALS.some((key) => isRefusal(error, key));
}
