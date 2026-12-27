import { log } from '@openvaa/app-shared';
import { ReadinessReasonsSchema } from '#lib/admin/questions/readiness.ts';
import { reportAnswerMismatch } from '../utils/parseOutcome';
import { isRefusal } from '../utils/refusalCodes';
import type { z } from 'zod';
import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';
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

/**
 * A write of a question or a category that the content rules refuse.
 * - `unconfirmed`: it changes what stored answers mean, and the caller has not confirmed that.
 * - `notReady`: it would leave the row published without what `reasons` lists.
 */
export type ContentPolicyRefusal = { type: 'unconfirmed' } | { type: 'notReady'; reasons: Array<ReadinessReason> };

/** The outcome of a version-guarded write of a question or a category. */
export type ContentWriteOutcome = VersionedWriteOutcome | ContentPolicyRefusal;

/** The outcome of deleting a row. `not-found`: no such row is visible to the caller in this project. */
export type DeleteOutcome = { type: 'deleted' } | { type: 'not-found' } | { type: 'forbidden' } | { type: 'failure' };

/** The refusals of a value the database does not take: a trigger's own check, a check constraint and an argument check. */
const INVALID_VALUE_REFUSALS: ReadonlyArray<RefusalKey> = ['raised', 'checkViolation', 'invalid'];

/** The outcome type each database refusal an admin write tells apart is answered with. */
const REFUSAL_OUTCOMES = {
  rowChanged: 'changed',
  answersInvalidated: 'answersInvalidated',
  // Only an import accepts these two: its plan confirms the changes, so an unconfirmed one was answered since the plan was made.
  unconfirmed: 'changed',
  incomplete: 'incomplete',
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
  invalidLabel: 'invalid-label',
  reservedLabel: 'reserved-label',
  noTenantZone: 'no-tenant-zone',
  noPlan: 'no-plan',
  protectedElection: 'protected-election',
  contestantLimit: 'contestant-limit',
  duplicate: 'duplicate',
  forbidden: 'forbidden',
  invalid: 'invalid',
  checkViolation: 'invalid',
  localeNotSupported: 'invalid'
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
 * The checked answer of a read, or why there is none.
 * @param call - The RPC, for the failure record.
 * @param reply - The RPC's reply.
 * @param schema - What its answer has to match.
 * @param accepted - The refusals the read answers with an outcome of their own.
 * @returns `success` with the answer, an accepted refusal, or a failure for any other error or an answer out of shape.
 */
export function checkedAnswer<TValue, TKey extends OutcomeRefusalKey = never>(
  call: string,
  { data, error }: { data: unknown; error: { code?: string } | null },
  schema: z.ZodType<TValue>,
  accepted: ReadonlyArray<TKey> = []
): { type: 'success'; value: TValue } | { type: RefusalType<TKey> } | { type: 'failure' } {
  if (error) {
    reportRpcFailure(call, error.code);
    return rpcRefusalOf(error, accepted);
  }
  const parsed = schema.safeParse(data);
  return parsed.success ? { type: 'success', value: parsed.data } : reportAnswerFailure(call, parsed.error);
}

/**
 * The outcome of a write whose reply is empty.
 * @param call - The RPC, for the failure record.
 * @param error - The write's error.
 * @param accepted - The refusals the write answers with an outcome of their own.
 * @returns `success`, an accepted refusal or a failure.
 */
export function emptyReplyOutcome<TKey extends OutcomeRefusalKey>(
  call: string,
  error: { code?: string } | null,
  accepted: ReadonlyArray<TKey>
): { type: 'success' } | { type: RefusalType<TKey> } | { type: 'failure' } {
  if (!error) return { type: 'success' };
  reportRpcFailure(call, error.code);
  return rpcRefusalOf(error, accepted);
}

/**
 * The outcome of a write of one row, which row-level security answers with no row when the caller may not make it.
 * @param call - The table and operation, for the failure record.
 * @param rows - The rows written.
 * @param error - The write's error.
 * @param accepted - The refusals the write answers with an outcome of their own.
 * @returns `success`, `not-changed` for no row, an accepted refusal or a failure.
 */
export function rowWriteOutcome<TKey extends OutcomeRefusalKey>(
  call: string,
  rows: ReadonlyArray<unknown> | null,
  error: { code?: string } | null,
  accepted: ReadonlyArray<TKey>
): { type: 'success' } | { type: 'not-changed' } | { type: RefusalType<TKey> } | { type: 'failure' } {
  if (error) return emptyReplyOutcome(call, error, accepted);
  return rows?.length === 1 ? { type: 'success' } : { type: 'not-changed' };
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

/**
 * The content rule that refused a write, told by its SQLSTATE.
 * @param error - The write's error.
 * @returns The refusal, its reasons read from the error's detail; a failure when they cannot be read; or undefined for any other error.
 */
export function contentPolicyRefusalOf(error: {
  code?: string;
  details?: string | null;
}): ContentPolicyRefusal | { type: 'failure' } | undefined {
  if (isRefusal(error, 'unconfirmed')) return { type: 'unconfirmed' };
  if (!isRefusal(error, 'incomplete')) return undefined;
  const reasons = ReadinessReasonsSchema.safeParse(jsonOf(error.details));
  return reasons.success
    ? { type: 'notReady', reasons: reasons.data }
    : reportAnswerFailure('enforce_content_rule', reasons.error);
}

/**
 * {@link versionedWriteOutcome} for a write of a question or a category, which the content rules may refuse too.
 */
export function contentWriteOutcome(
  call: string,
  error: { code?: string; details?: string | null } | null,
  data: { updated_at: unknown } | null
): ContentWriteOutcome {
  return (error && contentPolicyRefusalOf(error)) || versionedWriteOutcome(call, error, data);
}

/** The value of a JSON text, or undefined when it is not one. */
export function jsonOf(text: string | null | undefined): unknown {
  try {
    return JSON.parse(text ?? '');
  } catch {
    return undefined;
  }
}

/** Whether a write was refused for a value the database does not take, told by its SQLSTATE alone. */
export function isInvalidValue(error: { code?: string }): boolean {
  return INVALID_VALUE_REFUSALS.some((key) => isRefusal(error, key));
}
