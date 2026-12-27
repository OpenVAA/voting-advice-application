import { log } from '@openvaa/app-shared';
import { CONDENSATION_LANGUAGES } from '@openvaa/argument-condensation';
import { fail } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getProjectLocales } from '#lib/i18n/index.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { aiDraftDecisionOf, readAiDrafts, resolveAiDrafts } from '#lib/server/admin/features/aiDrafts.ts';
import { condenseArguments } from '#lib/server/admin/features/condenseArguments.ts';
import { requireAdminFeatureAction, requireFeaturePage } from '#lib/server/admin/requireFeature.ts';
import type { Actions } from '@sveltejs/kit';

/**
 * Answer 404 when the project's enabled features lack `llm`, so the page is not offered; otherwise answer the languages condensation is offered in and the drafts waiting for review, none for a caller the layout does not admit.
 */
export async function load({ fetch, locals, parent }) {
  const admitted = await requireFeaturePage({ fetch, locals, parent }, 'llm');
  return {
    languages: admitted ? condensationLanguages() : [],
    drafts: admitted ? await readAiDrafts(createAdminWriter({ fetch, locals }), getLocale(), ['arguments']) : []
  };
}

/**
 * Handle form submit from the UI to start condensation.
 */
export const actions = {
  default: async ({ fetch, request, locals }) => {
    try {
      // First, before the form body is read and before any writer or job is built.
      const denied = await requireAdminFeatureAction({ fetch, locals }, 'llm');
      if (denied) return denied;

      const formData = await request.formData();

      // A review of drafts is this page's other submission: the same gate, then the decision alone.
      const decision = aiDraftDecisionOf(formData);
      if (decision === 'invalid') return fail(400, { type: 'error', error: 'Invalid review' });
      if (decision) {
        const outcome = await resolveAiDrafts(createAdminWriter({ fetch, locals }), decision);
        return outcome === 'failed'
          ? fail(500, { type: 'error', error: 'Internal server error' })
          : { type: 'success' };
      }
      const language = formData.get('language')?.toString() || getLocale();
      if (!condensationLanguages().includes(language))
        return fail(400, { type: 'error', error: 'Unsupported language' });
      const electionId = formData.get('electionId')?.toString();
      const questionIds = formData.getAll('questionIds').map((id) => id.toString());

      if (!electionId) {
        return fail(400, { type: 'error', error: 'Missing electionId' });
      }

      // The author is the address of the session the gate above verified, never a value the form sends.
      const { user } = await locals.safeGetSession();
      if (!user?.email) return fail(403, { type: 'error', error: 'Administrator access required' });

      // Start the job: insert its `admin_jobs` row as `running`, over the request's own client, so the row is written as the admin who submitted the form. The database admits one live job per feature and project, and refuses a second start.
      const jobInfo = await createAdminWriter({ fetch, locals }).startJobRecord({
        jobType: 'ArgumentCondensation',
        author: user.email,
        electionId
      });
      if (!jobInfo) return fail(409, { type: 'error', error: 'A job of this feature is already running' });

      // The job gets this request's own source, not this action's writer, so it builds ONE writer of its own and holds it for its whole run.
      const result = await condenseArguments({
        electionId,
        questionIds,
        source: { fetch, locals },
        locale: language,
        jobId: jobInfo.id
      });
      return result ? { type: 'success' } : fail(500);
    } catch (err) {
      // THE INTERNAL DETAIL GOES TO THE LOG AND NOWHERE ELSE. The adapter's message names an internal API route and an internal class; a caller can act on neither, and this action used to return it verbatim in the response body while its sibling returned a generic string for the same failure. Byte-identical to the block its sibling `question-info/+page.server.ts` closes with, apart from this log's own prefix, because two answers to one failure is the same drift as two spellings of one authorization decision.
      log.error(`[Admin App argument condensation] ${err instanceof Error ? err.message : String(err)}`);
      return fail(500, { type: 'error', error: 'Internal server error' });
    }
  }
} satisfies Actions;

/**
 * The project's locales argument condensation has prompts for, read per call so a server answers the requesting project's list.
 * @returns The locale codes, in the project's order.
 */
function condensationLanguages(): Array<string> {
  return getProjectLocales().filter((code) => (CONDENSATION_LANGUAGES as ReadonlyArray<string>).includes(code));
}
