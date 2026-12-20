import { log } from '@openvaa/app-shared';
import { CONDENSATION_LANGUAGES } from '@openvaa/argument-condensation';
import { error, fail } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getProjectLocales, t } from '#lib/i18n/index.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { condenseArguments } from '#lib/server/admin/features/condenseArguments.ts';
import { requireAdminAction } from '#lib/server/admin/requireAdminAction.ts';
import { featureEnabled, requireFeatureAction } from '#lib/server/admin/requireFeature.ts';
import type { Actions } from '@sveltejs/kit';

/**
 * The project's locales argument condensation has prompts for, read per call so a server answers the requesting project's list.
 * @returns The locale codes, in the project's order.
 */
function condensationLanguages(): Array<string> {
  return getProjectLocales().filter((code) => (CONDENSATION_LANGUAGES as ReadonlyArray<string>).includes(code));
}

/**
 * Answer 404 when the project's enabled features lack `llm`, so the page is not offered; otherwise answer the languages condensation is offered in.
 *
 * It awaits its parent first: SvelteKit runs a page's server load in parallel with its layouts' loads unless it awaits the parent, and awaiting it puts the `(protected)` layout's admin gate before the feature read. A caller that layout does not admit is answered with nothing read. A list that cannot be read leaves the page to that gate; the action still refuses.
 */
export async function load({ fetch, locals, parent }) {
  const { admitted } = await parent();
  if (!admitted) return { languages: [] };
  if ((await featureEnabled({ fetch, locals }, 'llm')) === 'disabled') error(404, t('error.404'));
  return { languages: condensationLanguages() };
}

/**
 * Handle form submit from the UI to start condensation.
 */
export const actions = {
  default: async ({ fetch, request, locals }) => {
    try {
      // THE ADMIN GATE, AND IT IS FIRST — before the form body is read, before the job is started. Order is the property here, not presence: a gate placed after the writer call would let exactly the same work happen and would only change what is reported afterwards. This action and its sibling `question-info/+page.server.ts` open with the same four lines, the same admin gate and then the same `llm` gate, so the one authorization decision is spelled once. The `llm` feature gate follows the admin gate, still before the form body is read and before any writer or job: a project whose enabled features lack `llm` is refused with 403, and one whose list cannot be read with 503.
      const denied = await requireAdminAction({ fetch, locals });
      if (denied) return denied;
      const featureDenied = await requireFeatureAction({ fetch, locals }, 'llm');
      if (featureDenied) return featureDenied;

      const formData = await request.formData();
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
