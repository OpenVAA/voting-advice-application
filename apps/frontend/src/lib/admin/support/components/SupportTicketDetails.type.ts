import type { SupportTicketRow } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';

export type SupportTicketDetailsProps = SvelteHTMLElements['details'] & {
  /**
   * The ticket.
   */
  row: SupportTicketRow;
  /**
   * Whether the ticket is the one the address opens, which is shown open and takes the focus of the navigation.
   */
  open: boolean;
};
