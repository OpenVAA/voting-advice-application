import type { ContestantListRow, ServedEntityType } from '@openvaa/app-shared';
import type { RowSelection } from '#lib/admin/components/selection/index.ts';
import type { InvitationMode } from '../invitationModes';

export type ContestantBulkActionsProps = {
  /** The contestants' type. */
  type: ServedEntityType;
  /** The rows selected on the page. */
  selection: RowSelection<ContestantListRow>;
  /** The search part of the list's address, which "select all" finds the contestants with. */
  query: string;
  /** How many contestants every page has together. */
  total: number;
  /** The ways to register that the project allows for the type. */
  modes: ReadonlyArray<InvitationMode>;
  /** Called after an action ended, with the sentence that says what it did. */
  onDone: (message: string) => void;
};
