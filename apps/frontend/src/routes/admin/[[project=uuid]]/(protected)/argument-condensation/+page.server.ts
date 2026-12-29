import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { requireFeaturePage } from '#lib/server/admin/requireFeature.ts';
import { condensationLanguages } from '#lib/server/commands/admin/jobs.ts';

/**
 * Answer 404 when the project's enabled features lack `llm`, so the page is not offered; otherwise answer the languages condensation is offered in, none for a caller the layout does not admit.
 */
export async function load({ fetch, locals, parent }) {
  const admitted = await requireFeaturePage({ fetch, locals, parent }, 'llm');
  return { languages: admitted ? condensationLanguages(projectLocales()) : [] };
}
