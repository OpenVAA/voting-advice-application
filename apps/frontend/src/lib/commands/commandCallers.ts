import { encodeCommandBody } from './commandBody';
import type { CommandResult, CommandTransport } from './command.type';

/**
 * The Commands of an app as functions by name, which its context gives the pages. The registry is only a type here, so its schemas are not sent to the browser: the server checks each payload.
 * @param transport - Carries each call to where the Command runs.
 * @returns The callers.
 */
export function createCommandCallers<TCallers extends object>(transport: CommandTransport): TCallers {
  return new Proxy({} as TCallers, {
    get: (_target, name) => (typeof name === 'string' ? (payload: unknown) => transport(name, payload) : undefined)
  });
}

/**
 * A transport that posts each Command to the app's server.
 * @param urlOf - The address of a Command by its name, read at the call.
 * @returns The transport. It never rejects: a request that got no readable answer is an `error` result.
 */
export function serverTransport(urlOf: (name: string) => string): CommandTransport {
  return async (name, payload) => {
    const body = encodeCommandBody(payload);
    let status: number | undefined;
    try {
      const response = await fetch(urlOf(name), {
        method: 'POST',
        body,
        // A form's content type carries its boundary, which the browser sets.
        headers: typeof body === 'string' ? { 'content-type': 'application/json' } : undefined
      });
      status = response.status;
      const result: unknown = await response.json();
      if (isCommandResult(result)) return result;
    } catch {
      // Answered below as a request without an answer.
    }
    return commandError(status);
  };
}

/** The result of a Command that was not answered. */
export function commandError(status?: number): Extract<CommandResult, { type: 'error' }> {
  const code = status ?? 500;
  return { type: 'error', status, error: { status: code, message: String(code) } };
}

function isCommandResult(value: unknown): value is CommandResult {
  const type = (value as { type?: unknown } | null)?.type;
  return type === 'success' || type === 'failure' || type === 'error';
}
