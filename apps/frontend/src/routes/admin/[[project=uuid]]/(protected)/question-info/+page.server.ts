import { log } from '@openvaa/app-shared';
import { QUESTION_INFO_OPERATION } from '@openvaa/question-info';
import { error, fail } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { t } from '#lib/i18n/index.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { generateQuestionInfo } from '#lib/server/admin/features/generateQuestionInfo.ts';
import { requireAdminAction } from '#lib/server/admin/requireAdminAction.ts';
import { featureEnabled, requireFeatureAction } from '#lib/server/admin/requireFeature.ts';
import type { Actions } from '@sveltejs/kit';

/**
 * Answer 404 when the project's enabled features lack `llm`, so the page is not offered.
 *
 * It awaits its parent first: SvelteKit runs a page's server load in parallel with its layouts' loads unless it awaits the parent, and awaiting it puts the `(protected)` layout's admin gate before the feature read. A caller that layout does not admit is answered with nothing read. A list that cannot be read leaves the page to that gate; the action still refuses.
 */
export async function load({ fetch, locals, parent }) {
  const { admitted } = await parent();
  if (!admitted) return {};
  if ((await featureEnabled({ fetch, locals }, 'llm')) === 'disabled') error(404, t('error.404'));
  return {};
}

/**
 * Handle form submit from the UI to start question info generation.
 */
export const actions: Actions = {
  default: async ({ fetch, request, locals }) => {
    try {
      // THE ADMIN GATE, AND IT IS FIRST — before the form body is read, before the job is started. Order is the property here, not presence: a gate placed after the writer call would let exactly the same work happen and would only change what is reported afterwards. This action and its sibling `argument-condensation/+page.server.ts` open with the same four lines, the same admin gate and then the same `llm` gate, so the one authorization decision is spelled once. The `llm` feature gate follows the admin gate, still before the form body is read and before any writer or job: a project whose enabled features lack `llm` is refused with 403, and one whose list cannot be read with 503.
      const denied = await requireAdminAction({ fetch, locals });
      if (denied) return denied;
      const featureDenied = await requireFeatureAction({ fetch, locals }, 'llm');
      if (featureDenied) return featureDenied;

      const formData = await request.formData();
      const electionId = formData.get('electionId')?.toString();
      const questionIds = formData.getAll('questionIds').map((id) => id.toString());
      const language = formData.get('language')?.toString() || getLocale();
      const operationsString = formData.get('operations')?.toString() || '';
      const sectionTopicsString = formData.get('sectionTopics')?.toString() || '';
      const customInstructions = formData.get('customInstructions')?.toString() || '';
      const questionContext = formData.get('questionContext')?.toString() || '';

      if (!electionId) {
        return fail(400, { type: 'error', error: 'Missing electionId' });
      }

      // Parse operations
      const operations = operationsString.split(',').filter((op) => op.trim());
      if (operations.length === 0) {
        return fail(400, { type: 'error', error: 'No operations selected' });
      }

      // Map operation strings to enum values
      const operationEnums = operations.map((op) => {
        if (op === 'terms') return QUESTION_INFO_OPERATION.Terms;
        if (op === 'infoSections') return QUESTION_INFO_OPERATION.InfoSections;
        throw new Error(`Invalid operation: ${op}`);
      });

      // Parse section topics (comma-separated)
      const sectionTopics = sectionTopicsString
        .split(',')
        .map((topic) => topic.trim())
        .filter((topic) => topic.length > 0);

      // The author is the address of the session the gate above verified, never a value the form sends.
      const { user } = await locals.safeGetSession();
      if (!user?.email) return fail(403, { type: 'error', error: 'Administrator access required' });

      // Start the job: insert its `admin_jobs` row as `running`, over the request's own client, so the row is written as the admin who submitted the form. The database admits one live job per feature and project, and refuses a second start.
      const jobInfo = await createAdminWriter({ fetch, locals }).startJobRecord({
        jobType: 'QuestionInfoGeneration',
        author: user.email,
        electionId
      });
      if (!jobInfo) return fail(409, { type: 'error', error: 'A job of this feature is already running' });

      // Run the generation. The job gets this request's own source, not this action's writer, so it builds ONE writer of its own and holds it for its whole run.
      const result = await generateQuestionInfo({
        electionId,
        questionIds,
        source: { fetch, locals },
        locale: language,
        jobId: jobInfo.id,
        operations: operationEnums,
        sectionTopics: sectionTopics.length > 0 ? sectionTopics : undefined,
        customInstructions: customInstructions || undefined,
        questionContext: questionContext || undefined
      });
      return result ? { type: 'success' } : fail(500);
    } catch (err) {
      // THE INTERNAL DETAIL GOES TO THE LOG AND NOWHERE ELSE. The adapter's message names an internal API route and an internal class; a caller can act on neither, and this action's sibling used to return it verbatim in the response body while this one returned a generic string for the same failure. Byte-identical to the block its sibling `argument-condensation/+page.server.ts` closes with, apart from this log's own prefix, because two answers to one failure is the same drift as two spellings of one authorization decision.
      log.error(`[Admin App question info] ${err instanceof Error ? err.message : String(err)}`);
      return fail(500, { type: 'error', error: 'Internal server error' });
    }
  }
};
