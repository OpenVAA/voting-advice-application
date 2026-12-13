import type { AdminFeature } from '#lib/admin/features.ts';

/**
 * Information about an admin job, a long-running run of an admin feature. It is read from the job's `admin_jobs` row and shown to the admin to track the job's progress and status.
 * @example {
 *   id: '123', jobType: 'ArgumentCondensation', author: 'admin@openvaa.org', status: 'running', progress: 0.5, startTime: '2024-01-01T00:00:00.000Z', lastActivityTime: '2024-01-01T00:04:30.000Z', infoMessages: [{ type: 'info', message: 'Job started', timestamp: '2024-01-01T00:00:00.000Z' }], warningMessages: [], errorMessages: [] }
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

export type JobMessage = {
  type: 'info' | 'warning' | 'error';
  message: string;
  timestamp: string; // ISO
};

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
