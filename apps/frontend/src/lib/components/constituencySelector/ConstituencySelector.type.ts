import type { Id } from '@openvaa/core';
import type { ConstituencyGroup, Election } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';

export type ConstituencySelectorProps = SvelteHTMLElements['div'] & {
  /**
   * The `Election`s for which to show the `Constituency`s.
   */
  elections: Array<Election>;
  /**
   * If `false`, each `Election` has a section of its own, headed by its name when there are several, also where two `Election`s share a `ConstituencyGroup` or one's group is implied by another's, and what is selected for one `Election` is never selected for another. Not read with `useSingleGroup`. @default true
   */
  combineElections?: boolean;
  /**
   * If `true`, the `Constituency`s are not ordered alphabetically. Default `false`.
   */
  disableSorting?: boolean;
  /**
   * Set to `true` if using the component on a dark (`base-300`) background. @default false
   */
  onShadedBg?: boolean;
  /**
   * Bindable value for the `Id`s of the selected `Constituency`s organized by `Election`.
   */
  selected?: { [electionId: Id]: Id | '' };
  /**
   * If specified, only this group is offered for selection. With several `Election`s the `Constituency` of each is implied from the one picked; with a single `Election` the picked `Constituency` is passed on as it is, whether or not that election is held in it. Only meaningful when there are multiple `Election`s whose `ConstituencyGroup` hierarchies overlap only partially. To be used when the `elections.startFromConstituencyGroup` setting is set.
   */
  useSingleGroup?: ConstituencyGroup;
  /**
   * A utility bindable value which is `true` when a selection has been made for each `Election` or for the single group if `useSingleGroup` is set.
   */
  readonly selectionComplete?: boolean;
  /**
   * Callback triggered when the selection changes.
   */
  onChange?: (details: { selected: { [electionId: Id]: Id }; selectionComplete: boolean }) => void;
};
