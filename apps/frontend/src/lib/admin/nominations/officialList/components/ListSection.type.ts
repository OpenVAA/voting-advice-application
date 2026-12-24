import type { ComparedRow, OfficialListData, RowChoice, RowStatus } from '../officialList.type';

export type ListSectionProps = {
  /** The state the rows have in common. */
  status: RowStatus;
  /** The rows, in the list's order. */
  rows: ReadonlyArray<ComparedRow>;
  /** What the list was compared with. */
  data: OfficialListData;
  /** What was chosen, by the row's place. */
  choices: Readonly<Record<number, RowChoice>>;
  /** Whether a write is under way. */
  busy: boolean;
  /** Called with a row's place and what was chosen for it, or undefined to drop the choice. */
  onChoose: (choices: Record<number, RowChoice | undefined>) => void;
  /** Called to open the choice among all candidates. */
  onPick: (row: ComparedRow) => void;
  /** Write the given rows. A returned string is a refusal the confirmation shows. */
  onWrite: (rows: ReadonlyArray<ComparedRow>) => Promise<string | void>;
};
