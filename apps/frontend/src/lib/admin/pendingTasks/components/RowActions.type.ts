import type { PendingTask } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { ParentEntityLists, RequestGroupRow, SubmitNominationAction } from './ResolveRequestDialog.type';

export type RowActionsProps = SvelteHTMLElements['div'] & {
  /**
   * The queue row the actions are for.
   */
  row: PendingTask;
  /**
   * The project's parties and alliances, which a merge chooses from, or null when they could not be read or the user may not resolve nominations.
   */
  parents: ParentEntityLists | null;
  /**
   * Whether the user may resolve this row, by its kind: a name change with the right to decide names, every other row with the right to resolve nominations. Without it nothing is rendered.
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
