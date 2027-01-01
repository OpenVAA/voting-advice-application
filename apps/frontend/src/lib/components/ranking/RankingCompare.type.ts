import type { RankingRangeLabels } from '@openvaa/app-shared';
import type { AnyChoice } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { Answerer } from '../questions/answerer';

/** One side's ranking in a comparison. */
export type ComparedRanking = {
  /**
   * Whose ranking it is. Without it, the ranking is the voter's own.
   */
  answerer?: Answerer;
  /**
   * The ranked choices, best first, e.g. `question.getChoices(answer)`.
   */
  ranked: Array<AnyChoice>;
};

export type RankingCompareProps = SvelteHTMLElements['table'] & {
  /**
   * The choices of the ranking question, whose number sets the width of the rank column.
   */
  options: Array<AnyChoice>;
  /**
   * The rankings, each in a column of its own, in the order to show them.
   */
  rankings: Array<ComparedRanking>;
  /**
   * The table's name, e.g. the question text. It is read by screen readers only.
   */
  caption: string;
  /**
   * The labels of the two ends of the ranking, e.g. `{ top: 'Most important', bottom: 'Least important' }`, already localized. Each is shown as plain text, only when given and not blank. @default undefined
   */
  rangeLabels?: RankingRangeLabels;
  /**
   * Whether only assistive technology gets the columns' headings, for a table under columns headed already. @default false
   */
  hideHeadings?: boolean;
  /**
   * Whether the ranking is shown on a shaded (`base-300`) background, where its cards are drawn in `base-100`. @default false
   */
  onShadedBg?: boolean;
};
