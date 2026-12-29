import type { CommandResult } from '#lib/commands/index.ts';

/**
 * The data a Command of the Contestant App answered.
 * @param result - What the Command answered.
 * @returns The data of a success.
 * @throws An error for every other result.
 */
export async function dataOrThrow<TSuccess>(result: Promise<CommandResult<TSuccess>>): Promise<TSuccess> {
  const answered = await result;
  if (answered.type === 'success') return answered.data;
  throw new Error(`The Command was not carried out: ${answered.status ?? 'no answer'}`);
}
