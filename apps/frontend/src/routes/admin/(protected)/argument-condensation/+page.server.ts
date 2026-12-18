import { log, staticSettings } from '@openvaa/app-shared';
import { CONDENSATION_LANGUAGES } from '@openvaa/argument-condensation';
import { fail } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { condenseArguments } from '#lib/server/admin/features/condenseArguments.ts';
import { requireAdminAction } from '#lib/server/admin/requireAdminAction.ts';
import type { Actions } from '@sveltejs/kit';

/** The supported locales argument condensation has prompts for. */
const LANGUAGES: Array<string> = staticSettings.supportedLocales
  .map(({ code }) => code)
  .filter((code) => (CONDENSATION_LANGUAGES as ReadonlyArray<string>).includes(code));

export function load() {
  return { languages: LANGUAGES };
}

/**
 * Handle form submit from the UI to start condensation.
 */
export const actions = {
  default: async ({ fetch, request, locals }) => {
    try {
      // THE ADMIN GATE, AND IT IS FIRST — before the form body is read, before the job is started. Order is the property here, not presence: a gate placed after the writer call would let exactly the same work happen and would only change what is reported afterwards. Byte-identical to the two lines its sibling `question-info/+page.server.ts` opens with, because two spellings of one authorization decision is the drift this phase exists to remove.
      const denied = await requireAdminAction({ fetch, locals });
      if (denied) return denied;

      const formData = await request.formData();
      const language = formData.get('language')?.toString() || getLocale();
      if (!LANGUAGES.includes(language)) return fail(400, { type: 'error', error: 'Unsupported language' });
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
