import type { ContestantAdminRefusal } from '@openvaa/app-shared';
import type { ReadinessReason } from '#lib/admin/questions/readiness.ts';

/** The refusals every admin write can answer besides its own. */
export type AdminRefusal = { type: 'forbidden' } | { type: 'invalid' } | { type: 'failure' };

/** The outcome of a version-guarded write: saved with the row's new version, refused because the row changed since it was read, refused for the caller, or failed. */
export type VersionedWriteOutcome =
  { type: 'saved'; version: string } | { type: 'changed' } | { type: 'forbidden' } | { type: 'failure' };

/** The outcome of deleting a row. `not-found`: no such row is visible to the caller in this project. */
export type DeleteOutcome = { type: 'deleted' } | { type: 'not-found' } | { type: 'forbidden' } | { type: 'failure' };

/**
 * What an operation on the accounts of contestants or on mailings resolves to: its result spread into the `success` arm, a refusal with its reason, or a failure.
 *
 * The `status` of a failure is the HTTP status the backend answered, when there was one. Nothing of the request or the answer is carried on it.
 */
export type ContestantAdminOutcome<TOk extends object> = ({ type: 'success' } & TOk) | ContestantAdminNoResult;

/** The arms of a {@link ContestantAdminOutcome} without a result: a refusal with its reason, or a failure with the HTTP status answered, when there was one. */
export type ContestantAdminNoResult =
  { type: 'refused'; reason: ContestantAdminRefusal } | { type: 'failure'; status?: number };

/** The outcome of a version-guarded write of a question or a category. `invalid`: a value the database does not take. */
export type ContentWriteOutcome = VersionedWriteOutcome | { type: 'invalid' } | ContentPolicyRefusal;

/**
 * A write of a question or a category that the content rules refuse.
 * - `unconfirmed`: it changes what stored answers mean or rewords an answered question, and the caller has not confirmed that.
 * - `notReady`: it would leave the row published without what `reasons` lists.
 */
export type ContentPolicyRefusal = { type: 'unconfirmed' } | { type: 'notReady'; reasons: Array<ReadinessReason> };
