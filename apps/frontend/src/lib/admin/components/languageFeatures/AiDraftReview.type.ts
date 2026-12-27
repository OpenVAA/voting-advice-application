import type { SvelteHTMLElements } from 'svelte/elements';
import type { AiDraftGroup } from '#lib/server/admin/features/aiDrafts.ts';

export type AiDraftReviewProps = SvelteHTMLElements['section'] & {
  /**
   * The drafts waiting for review, or `undefined` when they could not be read.
   */
  drafts: Array<AiDraftGroup> | undefined;
};
