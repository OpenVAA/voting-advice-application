/**
 * The error an `account-access` operation throws when the function refused the request at the bot check: the provider did not accept the visitor's token, or could not be asked. The refusal comes before any work of the operation, so it says nothing about the code or the address the request carried.
 */
export class BotCheckRefusedError extends Error {
  override name = 'BotCheckRefusedError';

  constructor() {
    super('The bot check refused the request');
  }
}

/**
 * Whether an answer of `account-access` is a refusal at the bot check.
 * @param status - The answer's status.
 * @param body - The answer's parsed body, or nothing when it could not be read.
 */
export function isBotCheckRefusal(status: number, body: unknown): boolean {
  if (status !== 422 && status !== 503) return false;
  const error = typeof body === 'object' && body !== null ? (body as { error?: unknown }).error : undefined;
  return error === 'bot-check-failed' || error === 'bot-check-unavailable';
}
