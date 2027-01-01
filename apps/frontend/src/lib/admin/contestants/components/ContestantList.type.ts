import type { ContestantListRow, ServedEntityType } from '@openvaa/app-shared';
import type { Image } from '@openvaa/data';
import type { CollectionListProps } from '#lib/admin/components/collectionList/index.ts';
import type { ContestantColumn } from '../columns';

export type ContestantListProps = Omit<
  CollectionListProps<ContestantListRow>,
  'columns' | 'rowId' | 'regionLabel' | 'testIdPrefix' | 'emptyText' | 'noResultsText'
> & {
  /**
   * The entity type the rows are, which the link to each contestant's page names.
   */
  type: ServedEntityType;
  /**
   * The image of each row that has one, by the row's id. A row without one shows its initials.
   */
  portraits?: Readonly<Record<string, Image>>;
  /**
   * The columns, as `contestantColumns` makes them for the page.
   */
  columns: ReadonlyArray<ContestantColumn>;
  /**
   * Called with the sentence that says a password reset or a sign-in link was sent.
   */
  onLinkSent: (message: string) => void;
};
