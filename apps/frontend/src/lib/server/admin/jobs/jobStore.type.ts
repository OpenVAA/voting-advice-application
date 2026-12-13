import type { AdminFeature } from '#lib/admin/features.ts';
import type { TranslationKey } from '#lib/types/generated/translationKey.ts';

/**
 * Information about an admin job, a long-running run of an admin feature. It is read from the job's `admin_jobs` row and shown to the admin to track the job's progress and status.
 * @example {
 *   id: '123', jobType: 'ArgumentCondensation', author: 'admin@openvaa.org', status: 'running', progress: 0.5, startTime: '2024-01-01T00:00:00.000Z', lastActivityTime: '2024-01-01T00:04:30.000Z', infoMessages: [{ type: 'info', key: 'adminApp.jobs.log.dataLoaded', timestamp: '2024-01-01T00:00:00.000Z' }], warningMessages: [], errorMessages: [] }
 */
export interface JobInfo {
  id: string;
  jobType: AdminFeature;
  author: string; // admin email
  status: JobStatus;
  progress: number; // 0-1 range
  startTime: string; // ISO
  endTime?: string; // ISO, set when job completes or fails
  lastActivityTime: string; // ISO, the last heartbeat of the task running the job
  infoMessages: Array<JobMessage>;
  warningMessages: Array<JobMessage>;
  errorMessages: Array<JobMessage>;
}

/**
 * A message of a job, stored as a translation key and its parameters so that it is shown in the locale of whoever reads it.
 * @example { type: 'info', key: 'adminApp.jobs.log.processingQuestion', params: { name: 'Taxes', index: 2, total: 7 }, timestamp: '2024-01-01T00:00:00.000Z' }
 */
export type JobMessage = {
  type: 'info' | 'warning' | 'error';
  /** The message's key, rendered with `t(key, params)`. */
  key: TranslationKey;
  /** The values of the message's placeholders. Text from outside the application, such as an LLM error, is passed verbatim as a `detail` parameter. */
  params?: JobMessageParams;
  timestamp: string; // ISO
};

/** The placeholder values of a {@link JobMessage}. */
export type JobMessageParams = Record<string, string | number>;

export type JobStatus = 'running' | 'completed' | 'failed' | 'aborted' | 'aborting';

export type PastJobStatus = Exclude<JobStatus, 'running' | 'aborting'>;

export type ActiveJobStatus = Exclude<JobStatus, 'completed' | 'failed' | 'aborted'>;

type JobQueryParamsBase = {
  jobType?: JobInfo['jobType'];
};

export type ActiveJobQueryParams = JobQueryParamsBase;

export type PastJobQueryParams = JobQueryParamsBase & {
  statuses?: ReadonlyArray<JobStatus>;
  startFrom?: Date;
};
