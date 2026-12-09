import type { QueueRow } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { ParentChoices, RequestGroupRow, SubmitNominationAction } from './ResolveRequestDialog.type';

export type RowActionsProps = SvelteHTMLElements['div'] & {
  /**
   * The queue row the actions are for.
   */
  row: QueueRow;
  /**
   * The project's parties and alliances, which a merge chooses from, or null when they could not be read.
   */
  parents: ParentChoices;
  /**
   * Whether the user may resolve the tasks. Without it nothing is rendered.
   */
  mayResolve: boolean;
  /**
   * Sends one action and answers its result.
   */
  onSubmit: SubmitNominationAction;
  /**
   * Opens the dialog that resolves a requested-parent group.
   */
  onResolve: (row: RequestGroupRow) => void;
  /**
   * Whether an action is being applied, which disables every control. @default false
   */
  pending?: boolean;
};
