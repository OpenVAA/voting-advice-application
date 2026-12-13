import { AbortError } from '@openvaa/core';
import type { Serializable } from '@openvaa/core';
import type { TranslationKey } from '#lib/types/generated/translationKey.ts';
import type { LiveJob } from './jobStore';
import type { PipelineController } from './pipelineController';

/**
 * The job-record half of an admin feature: the last write of the job's `admin_jobs` row and the abort/fail branch, in one place.
 *
 * The features keep their own control flow. Nothing in this module decides WHEN a job ends, only what is written when it does.
 */

/** What a feature hands over so the record can be written without the feature re-stating it on each path. */
type JobRecorderOptions = {
  /** The running job whose row is written. */
  job: LiveJob;
  /** The run's input parameters, recorded verbatim. */
  input: Serializable;
  /** The feature's controller, used only by the failure branch to report the failure. */
  controller: PipelineController;
  /**
   * The run's accumulated output AT THE MOMENT OF RECORDING.
   *
   * A thunk rather than a value because both features accumulate their results as they go and a record may be written from the `catch` — i.e. mid-accumulation.
   */
  getOutput: () => Serializable | null;
  /** The key of the message the failure is reported with on the non-abort branch, e.g. `'adminApp.jobs.log.argumentCondensationFailed'`. It takes the error's text as its `detail` parameter. */
  failureKey: TranslationKey;
};

/** What a feature holds: one call for each way a run ends without throwing, and one for the `catch`. */
export type JobRecorder = {
  /**
   * End the job as `completed`.
   * @param metadata - The feature's own summary, e.g. `{ questionsProcessed: n }`.
   */
  recordCompletion: (metadata: Serializable | null) => Promise<void>;
  /**
   * Handle a thrown error: end the job as `aborted`, or report the failure and end it as `failed`.
   * @param error - The value caught. An `AbortError` — matched by NAME, not by `instanceof`, because the class crosses a package boundary — is a cooperative abort rather than a failure.
   */
  recordFailure: (error: unknown) => Promise<void>;
};

/**
 * Build the recorder for one job run.
 * @param options - See {@link JobRecorderOptions}.
 * @returns The two calls a feature makes.
 */
export function createJobRecorder({ job, input, controller, getOutput, failureKey }: JobRecorderOptions): JobRecorder {
  return {
    recordCompletion: async (metadata) => {
      await job.finish('completed', { input, output: getOutput(), metadata });
    },

    recordFailure: async (error) => {
      // Job was aborted if the error is an AbortError. Avoid instanceof, check name instead.
      if (error && typeof error === 'object' && 'name' in error && error.name === AbortError.name) {
        job.addMessage('warning', 'adminApp.jobs.log.aborted');
        await job.finish('aborted', { input, output: getOutput(), metadata: null });
        return;
      }

      const message =
        error && typeof error === 'object' && 'message' in error ? String(error.message) : JSON.stringify(error);
      controller.report('error', failureKey, { detail: message });
      await job.finish('failed', { input, output: getOutput(), metadata: { error: message } });
    }
  };
}
