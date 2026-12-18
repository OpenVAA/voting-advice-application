/**
 * What a log line of an Edge Function may say about a failure: the error's name and code, each only when it is a short token, and, for an unset environment variable, the variable's name, which is configuration rather than anything a user sent.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest.
 */

/** What a log line may carry about a failure: the error's name and its code, and the name of an unset environment variable, and nothing else. */
export interface LogDetail {
  name?: string;
  code?: string;
  /** The environment variable an `ERR_ENV_UNCONFIGURED` failure names. */
  variable?: string;
}

const SAFE_LOG_TOKEN = /^[A-Za-z0-9_.:-]{1,64}$/;

/**
 * What a log line may say about a thrown value.
 *
 * A failure's message can quote the address or the code it failed on, so it is never logged. The name and the code are kept only when each is a short run of letters, digits and `_ . : -`, which an address cannot be. The `variable` of an `ERR_ENV_UNCONFIGURED` failure is kept under the same rule, so the line names the variable a deployment left unset; no other failure's `variable` is.
 *
 * @param error - Whatever was thrown or returned as an error
 * @returns The error's name and code, and an unset environment variable's name, each present only when it is such a token
 */
export function describeFailure(error: unknown): LogDetail {
  const detail: LogDetail = {};
  if (typeof error !== 'object' || error === null) return detail;
  const { name, code, variable } = error as { name?: unknown; code?: unknown; variable?: unknown };
  if (typeof name === 'string' && SAFE_LOG_TOKEN.test(name)) detail.name = name;
  if (typeof code === 'string' && SAFE_LOG_TOKEN.test(code)) detail.code = code;
  if (code === 'ERR_ENV_UNCONFIGURED' && typeof variable === 'string' && SAFE_LOG_TOKEN.test(variable)) {
    detail.variable = variable;
  }
  return detail;
}

/**
 * Write one log line through a logger that may throw. A logger that throws cannot change an outcome or an answer.
 *
 * @param deps - Whatever holds the logger
 * @param message - The fixed message
 * @param detail - What the line may say about a failure
 */
export function say(
  deps: { log(message: string, detail?: LogDetail): void },
  message: string,
  detail?: LogDetail
): void {
  try {
    if (detail === undefined) deps.log(message);
    else deps.log(message, detail);
  } catch {
    // Nothing can be done about a logger that fails, and the outcome does not depend on it.
  }
}

/**
 * The one writer of a function's log lines. A caller passes a fixed message and, at most, the name and code of a failure from {@link describeFailure}.
 *
 * @param prefix - The function's prefix, written before every message
 * @returns A logger that writes `<prefix> <message>` to the console's error stream, followed by the detail as JSON when it holds anything
 */
export function makeLog(prefix: string): (message: string, detail?: LogDetail) => void {
  return (message, detail) => {
    const suffix = detail && Object.keys(detail).length > 0 ? ` ${JSON.stringify(detail)}` : '';
    console.error(`${prefix} ${message}${suffix}`);
  };
}
