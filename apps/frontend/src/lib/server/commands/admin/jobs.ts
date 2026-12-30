import { isPlainObject } from '@openvaa/app-shared';
import { CONDENSATION_LANGUAGES } from '@openvaa/argument-condensation';
import { fail } from '@sveltejs/kit';
import { badInput, forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
import { condenseArguments } from '#lib/server/admin/features/condenseArguments.ts';
import { generateQuestionInfo } from '#lib/server/admin/features/generateQuestionInfo.ts';
import type { AdminFeature } from '#lib/admin/features.ts';
import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';
import type { AdminWriter } from '#lib/api/base/adminWriter/adminWriter.type.ts';
import type { JOB_COMMANDS } from '#lib/commands/admin/jobs.ts';
import type { JobRequest } from '#lib/server/admin/jobs/jobSource.ts';
import type { CommandHandlers } from '../command.type';
import type { AdminCommandContext } from './adminCommandContext.type';

const LOG_PREFIX = '[Admin App jobs]';

/**
 * The Commands on the jobs a language model does and on the drafts they write.
 *
 * - `condenseArguments` and `generateQuestionInfo` answer when the job has ended: `{ type: 'done' }`. `fail(409, { type: 'running' })` when a job of the feature is running already, and `fail(403, { type: 'off' })` when the project does not have the feature; the database decides both.
 * - `condenseArguments` sends candidates' texts to the model, so it also answers `fail(409, { type: 'notice-off' })`, and starts nothing, while the project's setting `privacy.aiProcessing` is not on: the Contestant App then does not tell candidates of the processing.
 * - `stopJobs`: `{ type: 'stopping', count }`. A job stops at its next check. `fail(404, { type: 'not-running' })` when the job named is not running.
 * - `reviewAiDrafts`: `{ type: 'reviewed' }`. `fail(409, { type: 'changed' })`, with nothing written, when the question's drafts have changed since the version given or it holds no such draft. It runs no model, so it needs only the right to edit questions, not the feature `llm`.
 *
 * Each can also answer a 400, a 403 or a 500 with `{ type: 'error', error }`.
 */
export const jobCommands = {
  condenseArguments: async (context, { electionId, questionIds, language }) => {
    if (!condensationLanguages(context.locales).includes(language)) return badInput();
    const noticeOn = await aiProcessingNoticeOn(context.writer);
    if (noticeOn === undefined) return internalError(LOG_PREFIX, 'condenseArguments');
    if (!noticeOn) return fail(409, { type: 'notice-off' as const });
    return runJob(context, 'ArgumentCondensation', electionId, (job) =>
      condenseArguments({ ...job, electionId, questionIds, locale: language })
    );
  },

  generateQuestionInfo: async (
    context,
    { electionId, questionIds, language, operations, sectionTopics, customInstructions, questionContext }
  ) => {
    if (!context.locales.includes(language)) return badInput();
    return runJob(context, 'QuestionInfoGeneration', electionId, (job) =>
      generateQuestionInfo({
        ...job,
        electionId,
        questionIds,
        locale: language,
        operations,
        sectionTopics: sectionTopics.length > 0 ? sectionTopics : undefined,
        customInstructions: customInstructions || undefined,
        questionContext: questionContext || undefined
      })
    );
  },

  stopJobs: async ({ writer }, { id }) => {
    const count = await writer.stopJobs(id);
    return id && !count ? fail(404, { type: 'not-running' as const }) : { type: 'stopping' as const, count };
  },

  reviewAiDrafts: async ({ writer }, { questionId, language, kind, expectedVersion, decision }) => {
    const outcome = await writer.resolveQuestionAiDrafts({
      id: questionId,
      locale: language,
      list: kind,
      decision,
      expectedVersion
    });
    if (outcome.type === 'changed') return fail(409, { type: 'changed' as const });
    return outcome.type === 'failure' ? internalError(LOG_PREFIX, 'reviewAiDrafts') : { type: 'reviewed' as const };
  }
} satisfies CommandHandlers<typeof JOB_COMMANDS, AdminCommandContext>;

/** Those of a project's locales that argument condensation has prompts for. */
export function condensationLanguages(locales: ReadonlyArray<string>): Array<string> {
  return locales.filter((code) => (CONDENSATION_LANGUAGES as ReadonlyArray<string>).includes(code));
}

/**
 * Whether the project tells candidates that AI tools process their texts: its stored setting `privacy.aiProcessing`.
 * @returns `undefined` when the settings cannot be read.
 */
export async function aiProcessingNoticeOn(
  writer: Pick<AdminWriter, 'getStoredSettings'>
): Promise<boolean | undefined> {
  const stored = await writer.getStoredSettings();
  if (stored.type !== 'success') return undefined;
  const privacy = isPlainObject(stored.settings) ? stored.settings.privacy : undefined;
  return isPlainObject(privacy) && privacy.aiProcessing === true;
}

/**
 * Start a job's record as the administrator and run the job to its end.
 * @param run - Runs the job. It is given the request's own source and not the writer, since a job builds one writer of its own for its whole run.
 */
async function runJob(
  { writer, jobRequest }: AdminCommandContext,
  jobType: AdminFeature,
  electionId: string,
  run: (job: { jobId: string; source: JobRequest }) => Promise<DataApiActionResult>
) {
  if (!jobRequest) return forbidden();
  const started = await writer.startJobRecord({ jobType, electionId });
  if (started.type === 'running') return fail(409, { type: 'running' as const });
  if (started.type === 'featureOff') return fail(403, { type: 'off' as const });
  const result = await run({ jobId: started.job.id, source: jobRequest });
  return result.type === 'success' ? { type: 'done' as const } : internalError(LOG_PREFIX, jobType);
}
