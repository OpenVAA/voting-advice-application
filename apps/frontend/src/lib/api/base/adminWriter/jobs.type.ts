import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';
import type {
  ListJobRecordsOptions,
  SetQuestionLocaleOptions,
  StartJobOutcome,
  StartJobRecordOptions,
  UpdateJobRecordOptions
} from '#lib/api/base/dataWriter.type.ts';
import type { JobInfo, JobStatus } from '#lib/server/admin/jobs/jobInfo.type.ts';

/** The jobs a language model does in this writer's project, and what they write. */
export interface JobAdminWriter {
  /**
   * Write one locale's lists of a question's locale-keyed custom data (`arguments`, `infoSections`, `terms`), keeping the other locales' lists.
   * @param options - The question, the locale, its lists and the version they were read at, if the write depends on it.
   * @returns `changed`, with nothing written, when the question is no longer at `expectedVersion`.
   * @throws For any other refusal or failure.
   */
  updateQuestionLocale(options: SetQuestionLocaleOptions): Promise<DataApiActionResult | { type: 'changed' }>;
  /**
   * Start an admin job, as the signed-in admin.
   *
   * The database admits one live job per project and feature, and none for a project without the feature. A live job whose task has stopped writing is set to `failed` first, so it does not hold the feature.
   * @param options - The feature and the election the job is scoped to.
   * @returns The new job, or which of the two kept it from starting.
   * @throws For any other refusal or failure.
   */
  startJobRecord(options: StartJobRecordOptions): Promise<StartJobOutcome>;
  /**
   * Write what a live job has come to, as the task running the job does about once a second and once more when the job ends.
   *
   * Only a live job (`running` or `aborting`) is written: a finished one, or one set to `failed` because its task had stopped writing, is left as it is.
   * @param options - The job and what to write.
   * @returns The job's status after the write, `aborting` when an admin has asked it to stop, or `undefined` when the job is no longer live.
   */
  updateJobRecord(options: UpdateJobRecordOptions): Promise<JobStatus | undefined>;
  /**
   * List the project's live or ended jobs, newest first. The project's stale live jobs are first set to `failed`, so a job whose task has stopped is listed as ended.
   * @param options - Which jobs to list.
   * @returns The jobs, at most `JOB_LIST_LIMIT`.
   */
  listJobRecords(options: ListJobRecordsOptions): Promise<Array<JobInfo>>;
  /**
   * Read one job of the project.
   * @param jobId - The job's id.
   * @returns The job, or `undefined` when the project has no such job.
   */
  getJobRecord(jobId: string): Promise<JobInfo | undefined>;
  /**
   * Ask running jobs of the project to stop by setting them `aborting`. The task running each job reads this on its next write and stops at its next abort check.
   * @param jobId - The job to stop, or none to stop every running job of the project.
   * @returns The number of jobs asked to stop.
   */
  stopJobs(jobId?: string): Promise<number>;
}
