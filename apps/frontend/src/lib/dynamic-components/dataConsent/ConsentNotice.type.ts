import type { SvelteHTMLElements } from 'svelte/elements';
import type { NoticePart, NoticeSection } from '$lib/analytics/notice';

export type ConsentNoticeProps = SvelteHTMLElements['div'] & {
  /**
   * The sentences of a consent prompt, each rendered as one paragraph.
   */
  parts?: ReadonlyArray<NoticePart>;
  /**
   * The sections of a privacy page, each rendered as a heading followed by its sentences. Rendered after `parts`.
   */
  sections?: ReadonlyArray<NoticeSection>;
  /**
   * The level of the section headings. @default 2
   */
  headingLevel?: 2 | 3;
};
