import { fail } from '@sveltejs/kit';
import { forbidden, internalError } from './actionFailures';
import type { ContestantAdminRefusal } from '@openvaa/app-shared';

/**
 * The answer to a `contestant-admin` operation that did not succeed. A 403 from the function is a refusal for the caller.
 * @param outcome - The outcome.
 * @param prefix - The prefix of the caller's log records.
 * @param call - The operation, for the log.
 */
export function contestantAdminFailure(
  outcome: { type: 'refused'; reason: ContestantAdminRefusal } | { type: 'failure'; status?: number },
  prefix: string,
  call: string
) {
  if (outcome.type === 'refused') return fail(422, { type: 'refused' as const, reason: outcome.reason });
  if (outcome.status === 401 || outcome.status === 403) return forbidden();
  return internalError(prefix, call);
}
