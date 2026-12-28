import { ContestantAdminEnvelopeSchema, log } from '@openvaa/app-shared';
import { reportAnswerFailure } from './adminRpcOutcome';
import { invokeWithEdgeRuntimeRetry } from '../utils/edgeRuntimeRefusal';
import type { ContestantAdminOperation, ContestantAdminRefusal } from '@openvaa/app-shared';
import type { Database } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';

/**
 * What a `contestant-admin` operation resolves to: its result spread into the `success` arm, a refusal with its reason, or a failure.
 *
 * A failure is an invocation that did not answer 2xx (`status` is then its HTTP status, when the client reported one), or an answer that did not match its schema. Nothing of the request or the answer is carried on it.
 */
export type ContestantAdminOutcome<TOk extends object> = ({ type: 'success' } & TOk) | ContestantAdminNoResult;

type ContestantAdminNoResult =
  { type: 'refused'; reason: ContestantAdminRefusal } | { type: 'failure'; status?: number };

/** Whose client a call is made with, and for which project. An admin writer is one. */
type ContestantAdminCaller = { readonly supabase: SupabaseClient<Database>; readonly projectId: string };

/** The event name of a `contestant-admin` call that answered with no usable result. A constant, so a sink keys on it; the operation and the status go in the attributes. */
const CONTESTANT_ADMIN_FAILURE_MESSAGE = 'A contestant-admin call did not answer with a usable result.';

/**
 * Invoke one operation of the `contestant-admin` Edge Function for the caller's project and validate its answer.
 *
 * The project is set after the operation's own fields, so no field can name another one; the function refuses a project other than the one its deployment serves.
 *
 * The envelope is validated first, then the result by the operation's own schema, so a refusal never needs a result and a result is never read unvalidated.
 * @param caller - The client and the project.
 * @param operation - The operation.
 * @param resultSchema - The schema of the operation's result.
 * @param fields - The operation's fields, under the function's keys.
 * @returns The validated result, the refusal, or a failure.
 */
export async function invokeContestantAdmin<TResult>(
  { supabase, projectId }: ContestantAdminCaller,
  operation: ContestantAdminOperation,
  resultSchema: z.ZodType<TResult>,
  fields: Record<string, unknown>
): Promise<{ type: 'success'; result: TResult } | ContestantAdminNoResult> {
  const { data, error } = await invokeWithEdgeRuntimeRetry(() =>
    supabase.functions.invoke('contestant-admin', { body: { ...fields, operation, project_id: projectId } })
  );
  if (error) {
    const status = httpStatusOf(error);
    log.warn(CONTESTANT_ADMIN_FAILURE_MESSAGE, { operation, status });
    return status === undefined ? { type: 'failure' } : { type: 'failure', status };
  }
  const envelope = ContestantAdminEnvelopeSchema.safeParse(data);
  if (!envelope.success) return reportAnswerFailure(`contestant-admin.${operation}`, envelope.error);
  if (!envelope.data.ok) return { type: 'refused', reason: envelope.data.refused };
  const result = resultSchema.safeParse(envelope.data.result);
  if (!result.success) return reportAnswerFailure(`contestant-admin.${operation}`, result.error);
  return { type: 'success', result: result.data };
}

/**
 * {@link invokeContestantAdmin}, with the result spread into the `success` arm.
 */
export async function contestantAdminResult<TResult extends object>(
  ...call: Parameters<typeof invokeContestantAdmin<TResult>>
): Promise<ContestantAdminOutcome<TResult>> {
  const outcome = await invokeContestantAdmin(...call);
  return outcome.type === 'success' ? { type: 'success', ...outcome.result } : outcome;
}

/**
 * The HTTP status of a failed Edge Function invocation, when the client reported one: a non-2xx answer carries its `Response` as `context`.
 * @param error - The invocation error.
 * @returns The status, or undefined for a transport failure.
 */
export function httpStatusOf(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null || !('context' in error)) return undefined;
  const { context } = error;
  return typeof Response !== 'undefined' && context instanceof Response ? context.status : undefined;
}
