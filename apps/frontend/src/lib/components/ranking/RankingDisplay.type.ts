import type { Id } from '@openvaa/core';
import type { AnyChoice } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';

export type RankingDisplayProps = SvelteHTMLElements['div'] & {
  /**
   * The choices of the ranking question, in the order the unranked ones are listed.
   */
  options: Array<AnyChoice>;
  /**
   * The ids of the ranked choices, best first. Ids not among `options` are skipped.
   */
  answer: Array<Id>;
};
