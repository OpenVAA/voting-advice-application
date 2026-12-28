/**
 * The log line of an Edge Function and what it may say: one JSON object per line, holding the function, a fixed message, the project the function serves when it is a uuid or the deployment scope of a request that names none, and a few members each of which is a short token. About a failure it says the error's name and code, each only when it is a short token, and, for an unset environment variable, the variable's name, which is configuration rather than anything a user sent.
 *
 * Pure functions with no Deno imports, no URL imports and no reference to the Deno global, so the module can be imported by both the Edge Functions and vitest.
 */

import { isUuid } from './guards.ts';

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

/** Whether the transport accepted a mail. */
export type MailOutcome = 'sent' | 'failed';

/** Counts one mail of a kind. */
export type CountMail = (mail: string, outcome: MailOutcome) => Promise<void>;

/** The members a log line may carry beyond its message. */
export interface LogFields extends LogDetail {
  /** The project the function serves for this request; written only when it is a uuid. */
  project?: string;
  /** Whom a request that names no project is served as. A line carries this or `project`, never both, once its logger is bound. */
  scope?: 'deployment';
  /** What the line records: one function call, or one mail. */
  event?: 'call' | 'mail';
  /** The operation the call asked for. */
  operation?: string;
  /** The HTTP status the call was answered with. */
  status?: number;
  /** The mail the line records. */
  mail?: string;
  /** The locale the mail was written in. */
  locale?: string;
  /** Whether the transport accepted the mail. */
  outcome?: MailOutcome;
}

/** A function's logger: a fixed message and, at most, the members of {@link LogFields}. */
export type Log = (message: string, fields?: LogFields) => void;

/** The string members a line keeps, each only when it is a short token. */
const TOKEN_MEMBERS = ['event', 'operation', 'mail', 'locale', 'outcome', 'name', 'code', 'variable'] as const;

/**
 * Write one log line through a logger that may throw. A logger that throws cannot change an outcome or an answer.
 *
 * @param deps - Whatever holds the logger
 * @param message - The fixed message
 * @param fields - The members the line carries
 */
export function say(deps: { log: Log }, message: string, fields?: LogFields): void {
  try {
    if (fields === undefined) deps.log(message);
    else deps.log(message, fields);
  } catch {
    // Nothing can be done about a logger that fails, and the outcome does not depend on it.
  }
}

/**
 * The one writer of a function's log lines. A caller passes a fixed message and, at most, the members of {@link LogFields}, a failure's from {@link describeFailure}.
 *
 * @param fn - The function's name, written as `fn` on every line
 * @returns A logger that writes one JSON object per line to the console's error stream: `{ fn, msg, ...fields }`, with `project` kept only when it is a uuid, `scope` only when it is `deployment`, `status` only when it is an integer, every other string member only when it is a short token, and any other member dropped
 */
export function makeLog(fn: string): Log {
  return (message, fields) => {
    const line: Record<string, string | number> = { fn, msg: message };
    if (fields !== undefined) {
      if (isUuid(fields.project)) line.project = fields.project;
      if (fields.scope === 'deployment') line.scope = fields.scope;
      for (const member of TOKEN_MEMBERS) {
        const value = fields[member];
        if (typeof value === 'string' && SAFE_LOG_TOKEN.test(value)) line[member] = value;
      }
      if (Number.isInteger(fields.status)) line.status = fields.status as number;
    }
    console.error(JSON.stringify(line));
  };
}

/**
 * A logger every line of which carries whom the request is served for: one project, or the deployment. A function binds it right after deciding that and passes it, as `log`, to every deps object of the request, so no line of a served request is written without `project` or `scope`.
 *
 * @param log - The function's logger
 * @param bound - The served project, or the deployment scope of a request that names no project
 * @returns A logger that writes through `log` with the bound member, in place of any `project` and `scope` the call site passes
 */
export function bindLog(log: Log, bound: { project: string } | { scope: 'deployment' }): Log {
  return (message, fields) => {
    const line: LogFields = { ...fields };
    delete line.project;
    delete line.scope;
    log(message, { ...line, ...bound });
  };
}

/**
 * Send one mail, write its one `mail` line, sent or failed, and count it. A failed line also carries what {@link describeFailure} says of the failure. A mail that could not be counted is only logged.
 *
 * @param deps - Whatever holds the logger and the counter, both bound to whom the request is served for
 * @param line - The kind of mail and the locale it was written in
 * @param send - Hands the mail to the transport
 * @throws Whatever `send` rejects with, after the failed line is written
 */
export async function sendLogged(
  deps: { log: Log; countMail: CountMail },
  line: { mail: string; locale: string },
  send: () => Promise<unknown>
): Promise<void> {
  async function count(outcome: MailOutcome): Promise<void> {
    try {
      await deps.countMail(line.mail, outcome);
    } catch (error) {
      say(deps, 'the mail could not be counted', describeFailure(error));
    }
  }

  try {
    await send();
  } catch (error) {
    say(deps, 'mail', { event: 'mail', ...line, outcome: 'failed', ...describeFailure(error) });
    await count('failed');
    throw error;
  }
  say(deps, 'mail', { event: 'mail', ...line, outcome: 'sent' });
  await count('sent');
}
