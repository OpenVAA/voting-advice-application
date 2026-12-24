import type { SupportResolveResult, SupportTicketRow } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { SubmitFunction } from '$app/forms';

export type SupportTicketActionBarProps = SvelteHTMLElements['form'] & {
  /**
   * The selected tickets, which the actions apply to.
   */
  rows: ReadonlyArray<SupportTicketRow>;
  /**
   * Whether an action is running, during which Delete does not open its dialog.
   */
  pending: boolean;
  /**
   * The resolution note. Bindable.
   */
  note: string;
  /**
   * The submit callback of the form that resolves, reopens or marks as spam. It cancels a submission made while an action runs.
   */
  enhanceResolve: SubmitFunction<{ type: 'done'; results: Array<SupportResolveResult> }>;
  /**
   * Called when the admin has confirmed the deletion of the selected tickets.
   */
  onDelete: () => void;
};
