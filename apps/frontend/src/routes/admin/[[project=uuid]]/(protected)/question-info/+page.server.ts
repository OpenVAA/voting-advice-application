import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { getLocale } from '#lib/paraglide/runtime.js';
import { readAiDrafts } from '#lib/server/admin/features/aiDrafts.ts';
import { requireFeaturePage } from '#lib/server/admin/requireFeature.ts';

/**
 * Answer 404 when the project's enabled features lack `llm`, so the page is not offered; otherwise answer the drafts waiting for review, none for a caller the layout does not admit.
 */
export async function load({ fetch, locals, parent }) {
  const admitted = await requireFeaturePage({ fetch, locals, parent }, 'llm');
  return {
    drafts: admitted
      ? await readAiDrafts(createAdminWriter({ fetch, locals }), getLocale(), ['infoSections', 'terms'])
      : []
  };
}
