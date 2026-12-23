import type { Id } from '@openvaa/core';
import type { Election } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';

export type ElectionSelectorProps = SvelteHTMLElements['div'] & {
  /**
   * The `Election`s to show.
   */
  elections: Array<Election>;
  /**
   * Bindable value for the `Id`s of the selected elections.
   */
  selected?: Array<Id>;
  /**
   * Callback triggered when the selection changes.
   */
  onChange?: (selected: Array<Id>) => void;
  /**
   * The `Id`s of the elections that are shown but cannot be selected. Such an election is never part of `selected`, and the single-option rule counts only the others.
   */
  disabledIds?: Array<Id>;
  /**
   * Notes shown below an election's name, outside its label, keyed by the election's `Id`. The election's checkbox is described by them.
   * - `unavailable`: why the election cannot be selected.
   * - `warnings`: cautions about the election, each shown as a warning.
   */
  optionNotes?: { [electionId: Id]: { unavailable?: string; warnings?: Array<string> } };
};
