/**
 * What a log line of an Edge Function may say about a failure: the error's name and code, each only when it is a short token, and nothing else.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest.
 */

/** What a log line may carry about a failure: the error's name and its code, and nothing else. */
export interface LogDetail {
  name?: string;
  code?: string;
}

const SAFE_LOG_TOKEN = /^[A-Za-z0-9_.:-]{1,64}$/;

/**
 * What a log line may say about a thrown value.
 *
 * A failure's message can quote the address or the code it failed on, so it is never logged. The name and the code are kept only when each is a short run of letters, digits and `_ . : -`, which an address cannot be.
 *
 * @param error - Whatever was thrown or returned as an error
 * @returns The error's name and code, each present only when it is such a token
 */
export function describeFailure(error: unknown): LogDetail {
  const detail: LogDetail = {};
  if (typeof error !== 'object' || error === null) return detail;
  const { name, code } = error as { name?: unknown; code?: unknown };
  if (typeof name === 'string' && SAFE_LOG_TOKEN.test(name)) detail.name = name;
  if (typeof code === 'string' && SAFE_LOG_TOKEN.test(code)) detail.code = code;
  return detail;
}
