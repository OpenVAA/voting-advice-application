import { CONDENSATION_LANGUAGES } from '@openvaa/argument-condensation';
import { fail } from '@sveltejs/kit';
import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { badInput, forbidden, internalError } from '#lib/server/admin/actionFailures.ts';
import { condenseArguments } from '#lib/server/admin/features/condenseArguments.ts';
import { generateQuestionInfo } from '#lib/server/admin/features/generateQuestionInfo.ts';
import type { AdminFeature } from '#lib/admin/features.ts';
import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';
import type { JOB_COMMANDS } from '#lib/commands/admin/jobs.ts';
import type { JobRequest } from '#lib/server/admin/jobs/jobSource.ts';
import type { CommandHandlers } from '../command.type';
import type { AdminCommandContext } from './adminCommandContext.type';

const LOG_PREFIX = '[Admin App jobs]';

/**
 * The Commands on the jobs a language model does.
 *
 * - `condenseArguments` and `generateQuestionInfo` answer when the job has ended: `{ type: 'done' }`. `fail(409, { type: 'running' })` when a job of the feature is running already, and `fail(403, { type: 'off' })` when the project does not have the feature; the database decides both.
 * - `stopJobs`: `{ type: 'stopping', count }`. A job stops at its next check. `fail(404, { type: 'not-running' })` when the job named is not running.
 *
 * Each can also answer a 400, a 403 or a 500 with `{ type: 'error', error }`.
 */
export const jobCommands = {
  condenseArguments: async (context, { electionId, questionIds, language }) => {
    if (!condensationLanguages().includes(language)) return badInput();
    return runJob(context, 'ArgumentCondensation', electionId, (job) =>
      condenseArguments({ ...job, electionId, questionIds, locale: language })
    );
  },

  generateQuestionInfo: async (
    context,
    { electionId, questionIds, language, operations, sectionTopics, customInstructions, questionContext }
  ) => {
    if (!projectLocales().includes(language)) return badInput();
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
    const count = await writer.requestJobAbort(id);
    return id && !count ? fail(404, { type: 'not-running' as const }) : { type: 'stopping' as const, count };
  }
} satisfies CommandHandlers<typeof JOB_COMMANDS, AdminCommandContext>;

/** The project's languages that argument condensation has prompts for. */
export function condensationLanguages(): Array<string> {
  return projectLocales().filter((code) => (CONDENSATION_LANGUAGES as ReadonlyArray<string>).includes(code));
}

/**
 * Start a job's record as the administrator and run the job to its end.
 * @param run - Runs the job. It is given the request's own source and not the writer, since a job builds one writer of its own for its whole run.
 */
async function runJob(
  { writer, fetch, locals }: AdminCommandContext,
  jobType: AdminFeature,
  electionId: string,
  run: (job: { jobId: string; source: JobRequest }) => Promise<DataApiActionResult>
) {
  const { safeGetSession } = locals;
  if (!safeGetSession) return forbidden();
  const { user } = await safeGetSession();
  if (!user?.email) return forbidden();
  const started = await writer.startJobRecord({ jobType, author: user.email, electionId });
  if (started.type === 'running') return fail(409, { type: 'running' as const });
  if (started.type === 'featureOff') return fail(403, { type: 'off' as const });
  const result = await run({
    jobId: started.job.id,
    source: { fetch, locals: { projectId: locals.projectId, safeGetSession } }
  });
  return result.type === 'success' ? { type: 'done' as const } : internalError(LOG_PREFIX, jobType);
}
