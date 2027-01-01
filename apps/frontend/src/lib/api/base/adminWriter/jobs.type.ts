import type { AdminQuestionRow, AI_WRITTEN_LISTS } from '@openvaa/app-shared';
import type {
  ListJobRecordsOptions,
  QuestionLocaleCustomData,
  StartJobOutcome,
  StartJobRecordOptions,
  UpdateJobRecordOptions
} from '#lib/api/base/dataWriter.type.ts';
import type { JobInfo, JobStatus } from '#lib/server/admin/jobs/jobInfo.type.ts';

/** One of the lists of a question a language model may write. */
export type AiWrittenList = (typeof AI_WRITTEN_LISTS)[number];

/** The drafts a language model wrote for one question in one locale. */
export type SaveQuestionAiDraftsOptions = {
  /** The question. */
  id: string;
  /** The locale the drafts are in. */
  locale: string;
  /** The lists written. Each replaces the question's earlier drafts of that list in the locale, and an empty one removes them. */
  drafts: QuestionLocaleCustomData;
};

/** The drafts a question waits a review with, as the database lists them. */
export type QuestionAiDraftsRow = {
  questionId: string;
  /** The question's stored name by locale. */
  name: AdminQuestionRow['name'];
  /** The version of the question's drafts, exactly as the database delivered it. A decision names it. */
  version: string;
  /** The drafts by list and locale. Only the lists and locales that hold a draft are present. */
  drafts: Partial<Record<AiWrittenList, Record<string, Array<Record<string, unknown>>>>>;
};

/** The outcome of listing a project's drafts. */
export type QuestionAiDraftsOutcome = { type: 'success'; questions: Array<QuestionAiDraftsRow> } | { type: 'failure' };

/** A decision on the drafts of one list of a question in one locale. */
export type ResolveQuestionAiDraftsOptions = {
  /** The question. */
  id: string;
  locale: string;
  list: AiWrittenList;
  decision: 'approve' | 'discard';
  /** The version the drafts were listed at. */
  expectedVersion: string;
};

/** The jobs a language model does in this writer's project, and what they write. */
export interface JobAdminWriter {
  /**
   * Store what a language model wrote for a question in one locale as drafts. Nothing the question publishes changes: the drafts wait for an administrator's review.
   * @param options - The question, the locale and the lists written.
   * @throws For any refusal or failure.
   */
  saveQuestionAiDrafts(options: SaveQuestionAiDraftsOptions): Promise<void>;
  /**
   * List the drafts of the project's questions, in the questions' order.
   * @returns The questions that have drafts, or a failure.
   */
  listQuestionAiDrafts(): Promise<QuestionAiDraftsOutcome>;
  /**
   * Approve or discard the drafts of one list of a question in one locale. Approved drafts are published in place of the texts a language model wrote for that list and locale earlier; discarded ones are removed.
   * @param options - The drafts and the decision.
   * @returns `changed`, with nothing written, when the question's drafts are no longer at `expectedVersion` or hold none of the list and locale.
   */
  resolveQuestionAiDrafts(
    options: ResolveQuestionAiDraftsOptions
  ): Promise<{ type: 'success' } | { type: 'changed' } | { type: 'failure' }>;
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
