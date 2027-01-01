import { projectLocales } from '#lib/admin/utils/localeNames.ts';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { readAiDrafts } from '#lib/server/admin/features/aiDrafts.ts';
import { requireFeaturePage } from '#lib/server/admin/requireFeature.ts';
import { aiProcessingNoticeOn, condensationLanguages } from '#lib/server/commands/admin/jobs.ts';

/**
 * Answer 404 when the project's enabled features lack `llm`, so the page is not offered; otherwise answer the languages condensation is offered in, whether the project tells candidates that AI tools process their texts, and the drafts waiting for review, none for a caller the layout does not admit.
 *
 * `noticeOff` is true only when the setting was read and is off: the Command refuses a start then, and decides alone when the setting cannot be read.
 */
export async function load({ fetch, locals, parent }) {
  const admitted = await requireFeaturePage({ fetch, locals, parent }, 'llm');
  if (!admitted) return { languages: [], noticeOff: false, drafts: [] };
  const writer = createAdminWriter({ fetch, locals });
  const [noticeOn, drafts] = await Promise.all([aiProcessingNoticeOn(writer), readAiDrafts(writer, ['arguments'])]);
  return { languages: condensationLanguages(projectLocales()), noticeOff: noticeOn === false, drafts };
}
