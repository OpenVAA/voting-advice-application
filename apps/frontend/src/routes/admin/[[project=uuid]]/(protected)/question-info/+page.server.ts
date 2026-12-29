import { requireFeaturePage } from '#lib/server/admin/requireFeature.ts';

/**
 * Answer 404 when the project's enabled features lack `llm`, so the page is not offered.
 */
export async function load({ fetch, locals, parent }) {
  await requireFeaturePage({ fetch, locals, parent }, 'llm');
  return {};
}
