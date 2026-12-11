import type { Id } from '@openvaa/core';
import type { AnyChoice } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';

export type RankingCompareProps = SvelteHTMLElements['table'] & {
  /**
   * The choices of the ranking question, in the order each side's unranked ones are listed.
   */
  options: Array<AnyChoice>;
  /**
   * The ids of the entity's ranked choices, best first, shown in the left column. Ids not among `options` are skipped.
   */
  entityAnswer: Array<Id>;
  /**
   * The ids of the voter's ranked choices, best first, shown in the right column. Ids not among `options` are skipped.
   */
  voterAnswer: Array<Id>;
  /**
   * The heading of the entity's column, e.g. the entity's short name.
   */
  entityLabel: string;
  /**
   * The table's name, e.g. the question text. It is read by screen readers only.
   */
  caption: string;
};
