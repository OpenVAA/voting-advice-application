import { log } from '@openvaa/app-shared';
import type { createAdminWriter } from '#lib/api/adminWriter.ts';

/**
 * Mail the notices a nomination write recorded in a batch. A failed mail, a thrown call included, is logged with the batch and never thrown; the write stands either way.
 * @param writer - The request's admin writer.
 * @param batchId - The batch the nomination write recorded.
 * @param logPrefix - The prefix of the page's log records.
 * @returns Whether every mail was accepted.
 */
export async function mailNominationOutcome(
  writer: ReturnType<typeof createAdminWriter>,
  batchId: string,
  logPrefix: string
): Promise<boolean> {
  try {
    const outcome = await writer.notifyOutcome(batchId);
    if (outcome.type === 'success' && outcome.failed === 0) return true;
  } catch {
    // Logged below as a failed mail.
  }
  log.warn(`${logPrefix} The outcome mail did not go out to every recipient.`, { batchId });
  return false;
}
