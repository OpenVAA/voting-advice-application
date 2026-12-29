import type { RankingRangeLabels } from '@openvaa/app-shared';
import type { Id } from '@openvaa/core';
import type { AnyChoice } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';

export type RankingInputProps = SvelteHTMLElements['div'] & {
  /**
   * The base of the ids of the input's own elements. @default a per-instance id from `$props.id()`
   */
  id?: string;
  /**
   * The name of the input. It names the group unless `aria-labelledby` is given, and ends the name of every row's controls.
   */
  label: string;
  /**
   * The choices to rank.
   */
  options: Array<AnyChoice>;
  /**
   * The fewest choices to rank. With neither `minSelections` nor `maxSelections` every choice must be ranked; with only `maxSelections` the fewest is 1. Used to choose the controls and the count sentence only: the caller decides whether the value is valid. @default undefined
   */
  minSelections?: number | null;
  /**
   * The most choices to rank. With only `minSelections` it is the number of choices. At the effective maximum the pool is hidden. @default undefined
   */
  maxSelections?: number | null;
  /**
   * The ids of the ranked choices, best first. Bindable. @default []
   */
  value?: Array<Id>;
  /**
   * Called with the new ranking after every change, also when it ranks fewer choices than the minimum or none.
   */
  onChange?: (value: Array<Id>) => void;
  /**
   * Whether every control is disabled. @default false
   */
  disabled?: boolean;
  /**
   * Whether the ranking is shown as a static list, with no control and no drag. @default false
   */
  locked?: boolean;
  /**
   * The id of an element that describes the input, placed before the count sentence in the descriptions. @default undefined
   */
  describedBy?: string;
  /**
   * Whether the count sentence is drawn in the warning colour while the number ranked is outside the bounds. @default false
   */
  warnUnmetConstraint?: boolean;
  /**
   * The labels of the two ends of the ranking, e.g. `{ top: 'Most important', bottom: 'Least important' }`, already localized. Each is shown as plain text, only when given and not blank. @default undefined
   */
  rangeLabels?: RankingRangeLabels;
  /**
   * Whether the answer may be deleted: a ranking that needs every choice, whose rows have no Remove, then has a Delete answer button. For a caller with no delete control of its own. @default false
   */
  deletable?: boolean;
  /**
   * Whether the ranking is shown on a shaded (`base-300`) background, where its cards are drawn in `base-100`. @default false
   */
  onShadedBg?: boolean;
};
