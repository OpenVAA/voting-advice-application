/**
 * A running admin job, bound to its `admin_jobs` row.
 *
 * The jobs themselves are rows of `admin_jobs`: the feature's form action inserts a job's row through the admin writer's `startJobRecord`, and the `/api/admin/[[project=uuid]]/jobs/**` endpoints read the rows and request aborts through the same writer, so every frontend task sees the same jobs. A {@link LiveJob} is the one process-local piece: the running job's own progress and messages, written to its row on a timer, which is also the job's heartbeat.
 */

import { log } from '@openvaa/app-shared';
import { DEFAULT_MAX_MESSAGES } from '#lib/admin/components/jobs/shared.ts';
import type { Serializable } from '@openvaa/core';
import type { createAdminWriter } from '#lib/api/adminWriter.ts';
import type { TranslationKey } from '#lib/types/generated/translationKey.ts';
import type { JobMessage, JobMessageParams, PastJobStatus } from './jobInfo.type';

/**
 * How long a live job's row may go unwritten before the database reads it as failed (`fail_stale_admin_jobs`, which holds the same 30 seconds). A running job whose writes have failed for this long stops itself, since its row is failed and its feature can be started again.
 */
export const JOB_STALE_AFTER_MS = 30_000;

/**
 * How often a running job writes its row. This must stay well under {@link JOB_STALE_AFTER_MS}.
 */
export const JOB_HEARTBEAT_INTERVAL_MS = 1000;

/** The writer calls a live job makes. Typed off the selector so this module names no adapter. */
type JobRecordWriter = Pick<ReturnType<typeof createAdminWriter>, 'updateJobRecord'>;

/** What a job's last write records beside its end status. */
export type JobEndRecord = {
  input?: Serializable | null;
  output?: Serializable | null;
  metadata?: Serializable | null;
};

/**
 * A job this process is running, bound to its `admin_jobs` row.
 *
 * Progress and messages are held here and written to the row every {@link JOB_HEARTBEAT_INTERVAL_MS}, whether or not they changed, so the write doubles as the heartbeat. Each write reads back the row's status: `aborting` means an admin asked the job to stop, and a row that is no longer live means the job has been ended elsewhere (by the stale rule, for one). Writes that have kept failing for longer than {@link JOB_STALE_AFTER_MS}, as they do once the job's credential expires, mean the stale rule has failed the row. Each of these sets {@link LiveJob.abortRequested}, which the job's controller turns into an `AbortError` at its next abort check, so the run ends without saving further results.
 *
 * The timer is unreferenced, so a running job does not keep the process alive, and {@link LiveJob.finish} stops it.
 */
export class LiveJob {
  readonly id: string;
  readonly #writer: JobRecordWriter;
  #progress = 0;
  #messages: Array<JobMessage> = [];
  #abortRequested = false;
  #finished = false;
  #timer: ReturnType<typeof setInterval> | undefined;
  #write: Promise<void> | undefined;
  #lastWrittenAt = Date.now();
  #writesFailing = false;

  /**
   * @param jobId - The id of the job's row, as `startJobRecord` returned it.
   * @param writer - The job's own admin writer, which carries the initiating admin's credential for the whole run.
   */
  constructor(jobId: string, writer: JobRecordWriter) {
    this.id = jobId;
    this.#writer = writer;
    this.#timer = setInterval(() => void this.#heartbeat(), JOB_HEARTBEAT_INTERVAL_MS);
    this.#timer.unref?.();
  }

  /** Whether the job should stop: an admin asked it to, or its row is no longer live. */
  get abortRequested(): boolean {
    return this.#abortRequested;
  }

  /** The job's messages so far, oldest first. */
  get messages(): ReadonlyArray<JobMessage> {
    return this.#messages;
  }

  /**
   * Set the share of the job done.
   * @param value - From 0 to 1; a value outside is clamped.
   */
  setProgress(value: number): void {
    this.#progress = Math.max(0, Math.min(1, value));
  }

  /**
   * Add a message. Each type keeps its newest {@link DEFAULT_MAX_MESSAGES}.
   * @param type - The message's level.
   * @param key - The message's translation key.
   * @param params - The values of the message's placeholders.
   */
  addMessage(type: JobMessage['type'], key: TranslationKey, params?: JobMessageParams): void {
    this.#messages.push({ type, key, ...(params ? { params } : {}), timestamp: new Date().toISOString() });
    const ofType = this.#messages.filter((m) => m.type === type);
    if (ofType.length > DEFAULT_MAX_MESSAGES) {
      const dropped = new Set(ofType.slice(0, ofType.length - DEFAULT_MAX_MESSAGES));
      this.#messages = this.#messages.filter((m) => !dropped.has(m));
    }
  }

  /**
   * End the job: stop the heartbeat and write the end status with the job's last progress and messages. A job already ended does nothing, and so does a row that is no longer live.
   * @param status - How the job ended.
   * @param record - The input, output and summary to record.
   */
  async finish(status: PastJobStatus, record: JobEndRecord = {}): Promise<void> {
    if (this.#finished) return;
    this.#finished = true;
    clearInterval(this.#timer);
    await this.#write;
    if (status === 'completed') this.#progress = 1;
    await this.#writer.updateJobRecord({
      jobId: this.id,
      data: { progress: this.#progress, messages: this.#messages, endStatus: status, ...record }
    });
  }

  /** One heartbeat write, skipped while the previous one is still under way. */
  async #heartbeat(): Promise<void> {
    if (this.#finished || this.#write) return;
    this.#write = this.#writer
      .updateJobRecord({ jobId: this.id, data: { progress: this.#progress, messages: this.#messages } })
      .then((status) => {
        this.#lastWrittenAt = Date.now();
        this.#writesFailing = false;
        if (this.#finished || status === 'running') return;
        this.#requestAbort(
          status === 'aborting' ? 'adminApp.jobs.log.abortRequested' : 'adminApp.jobs.log.endedElsewhere'
        );
      })
      .catch((error: unknown) => {
        if (!this.#writesFailing) {
          this.#writesFailing = true;
          log.warn('An admin job could not write its heartbeat.', { jobId: this.id, err: error });
        }
        if (!this.#finished && Date.now() - this.#lastWrittenAt > JOB_STALE_AFTER_MS)
          this.#requestAbort('adminApp.jobs.log.endedElsewhere');
      })
      .finally(() => {
        this.#write = undefined;
      });
    await this.#write;
  }

  /** Ask the job to stop, adding the reason as a warning the first time. */
  #requestAbort(reason: TranslationKey): void {
    if (!this.#abortRequested) this.addMessage('warning', reason);
    this.#abortRequested = true;
  }
}
