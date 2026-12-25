import type { RankingRangeLabels } from '@openvaa/app-shared';
import type { AnyChoice } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';

export type RankingCompareProps = SvelteHTMLElements['table'] & {
  /**
   * The choices of the ranking question, in the order each side's unranked ones are listed. Their number sets the width of the rank column.
   */
  options: Array<AnyChoice>;
  /**
   * The voter's ranked choices, best first, shown in the right column, e.g. `question.getChoices(answer)`.
   */
  ranked: Array<AnyChoice>;
  /**
   * The other side's ranked choices, best first, shown in the left column, e.g. an entity's `question.getChoices(answer)`.
   */
  otherRanked: Array<AnyChoice>;
  /**
   * The heading of the other side's column, e.g. the entity's short name.
   */
  otherLabel: string;
  /**
   * The table's name, e.g. the question text. It is read by screen readers only.
   */
  caption: string;
  /**
   * The labels of the two ends of the ranking, e.g. `{ top: 'Most important', bottom: 'Least important' }`, already localized. Each is shown as plain text, only when given and not blank. @default undefined
   */
  rangeLabels?: RankingRangeLabels;
  /**
   * Whether the ranking is shown on a shaded (`base-300`) background, where its cards are drawn in `base-100`. @default false
   */
  onShadedBg?: boolean;
};
