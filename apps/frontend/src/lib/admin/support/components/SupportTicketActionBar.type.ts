import type { SupportTicketRow, SupportTicketStatus } from '@openvaa/app-shared';
import type { SelectionBarProps } from '#lib/admin/components/selection/index.ts';

export type SupportTicketActionBarProps = Omit<
  SelectionBarProps,
  'label' | 'count' | 'countId' | 'testId' | 'children'
> & {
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
   * Called with the status an admin gives the selected tickets.
   */
  onResolve: (status: SupportTicketStatus) => void;
  /**
   * Called when the admin has confirmed the deletion of the selected tickets.
   */
  onDelete: () => void;
};
