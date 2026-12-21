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
   * The labels of the two ends of the ranking, e.g. `{ top: 'Most important', bottom: 'Least important' }`, already localized. Each is shown as plain text, only when given and not blank. @default undefined
   */
  rangeLabels?: RankingRangeLabels;
};

/**
 * The labels of the two ends of a ranking, shown above and below the ranked list.
 */
export type RankingRangeLabels = {
  /**
   * The label of the best end, shown above the first rank.
   */
  top?: string;
  /**
   * The label of the worst end, shown below the last rank.
   */
  bottom?: string;
};
