/**
 * The answers of the edge runtime itself, given for a request it handed to no worker, so the function never ran it.
 *
 * The runtime answers 500 `{ code: 'Internal Server Error' }` when it could not hand the request to a worker, as when the worker it chose had just retired at its wall-clock limit, and 503 `{ code: 'BOOT_ERROR' }` when the worker failed to boot. Neither request reached the function's handler, so sending it again does no work twice. The runtime's other failure answers, `WORKER_ERROR` and `WORKER_LIMIT`, come after the handler ran, and no answer of the functions themselves carries a `code`.
 *
 * This module imports nothing, so the E2E clients that call the functions directly read the same rule.
 */

/** The runtime's `code` for each status at which it refuses a request before any worker ran it. */
const REFUSAL_CODES: Readonly<Record<number, string>> = Object.freeze({
  500: 'Internal Server Error',
  503: 'BOOT_ERROR'
});

/** How long to wait before sending a refused request again, so the runtime has replaced the retired worker. */
export const EDGE_RUNTIME_REFUSAL_RETRY_DELAY_MS = 250;

/**
 * Whether an answer is the edge runtime's refusal of a request no worker ran.
 *
 * @param status - The answer's HTTP status.
 * @param body - The answer's parsed JSON body, or `undefined` when it was not JSON.
 */
export function isEdgeRuntimeRefusal(status: number, body: unknown): boolean {
  const code = REFUSAL_CODES[status];
  if (code === undefined || typeof body !== 'object' || body === null) return false;
  return (body as Record<string, unknown>).code === code;
}

/**
 * Whether a failed response is the edge runtime's refusal of a request no worker ran. Reads a clone, so the response's own body stays unread.
 *
 * @param response - The failed response.
 */
export async function isEdgeRuntimeRefusalResponse(response: Response): Promise<boolean> {
  if (REFUSAL_CODES[response.status] === undefined) return false;
  const body: unknown = await response
    .clone()
    .json()
    .catch(() => undefined);
  return isEdgeRuntimeRefusal(response.status, body);
}

/**
 * Whether a `functions.invoke` error is the edge runtime's refusal of a request no worker ran. `functions.invoke` keeps the response as the error's `context` when an answer came.
 *
 * @param error - The error `functions.invoke` returned.
 */
export async function isEdgeRuntimeRefusalError(error: unknown): Promise<boolean> {
  const context = typeof error === 'object' && error !== null ? (error as { context?: unknown }).context : undefined;
  return context instanceof Response && isEdgeRuntimeRefusalResponse(context);
}

/**
 * Make a `functions.invoke` call, and make it once more after {@link EDGE_RUNTIME_REFUSAL_RETRY_DELAY_MS} when the edge runtime refused it before any worker ran it. The function did no work for the refused request, so the second request is the only one it sees. Every other answer, and the second answer whatever it is, is returned as it came.
 *
 * @param invoke - Makes the call.
 * @returns The answer of the call that counts.
 */
export async function invokeWithEdgeRuntimeRetry<TAnswer extends { error: unknown }>(
  invoke: () => Promise<TAnswer>
): Promise<TAnswer> {
  const answer = await invoke();
  if (!answer.error || !(await isEdgeRuntimeRefusalError(answer.error))) return answer;
  await new Promise((resolve) => setTimeout(resolve, EDGE_RUNTIME_REFUSAL_RETRY_DELAY_MS));
  return invoke();
}
