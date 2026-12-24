/**
 * Refuse an admin job whose identifier is missing, empty or blank, before anything is built from it.
 *
 * One declaration rather than one per feature, because two spellings of one validity decision drift apart the moment either is edited; `createJobSource`, the first statement of both job features, calls it before anything else, so a divergence between them is not expressible.
 *
 * The empty string and the whitespace-only string are refused alongside the absent value, because an empty identifier reaches the live job, its controller and the job recorder exactly as an absent one does — it produces a job whose record half is broken from its first instruction rather than an obvious failure.
 * @param jobId - The identifier the caller handed the job.
 * @throws If the identifier is absent, empty, or whitespace-only.
 */
export function assertValidJobId(jobId: string | undefined | null): void {
  if (typeof jobId !== 'string' || jobId.trim() === '')
    throw new Error('Cannot start an admin job: the jobId is missing, empty or blank.');
}
