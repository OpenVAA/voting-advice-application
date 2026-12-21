import type { RankingRangeLabels } from '@openvaa/app-shared';
import type { AnyChoice } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';

export type RankingDisplayProps = SvelteHTMLElements['div'] & {
  /**
   * The choices of the ranking question, in the order the unranked ones are listed. Their number sets the width of the rank column.
   */
  options: Array<AnyChoice>;
  /**
   * The ranked choices, best first, e.g. `question.getChoices(answer)`.
   */
  ranked: Array<AnyChoice>;
  /**
   * Whether the ranking is shown on a shaded (`base-300`) background, where its cards are drawn in `base-100`. @default false
   */
  onShadedBg?: boolean;
};
