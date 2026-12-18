import type { ContestantListNomination } from '@openvaa/app-shared';
import type { TranslationKey } from '#types/index.ts';

export type NominationCellProps = {
  /**
   * The row's nominations in the column's election.
   */
  nominations: ReadonlyArray<ContestantListNomination>;
  /**
   * What the nomination's parent is: a candidate's party or a party's alliance.
   */
  parentLabel: TranslationKey;
};
