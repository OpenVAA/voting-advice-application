import type { ListLabels } from '../listLabels';
import type { ComparedRow, RowChoice, RowStatus } from '../officialList.type';

export type ListSectionProps = {
  /** The state the rows have in common. */
  status: RowStatus;
  /** The rows, in the list's order. */
  rows: ReadonlyArray<ComparedRow>;
  /** The names of what the list was compared with. */
  labels: ListLabels;
  /** What was chosen, by the row's index in the list. */
  choices: Readonly<Record<number, RowChoice>>;
  /** Whether a comparison or a write is under way. */
  busy: boolean;
  /**
   * Called with what was chosen for rows, by the row's index in the list, or undefined to drop a choice.
   * @param place - The first of the rows' places in the section.
   */
  onChoose: (choices: Record<number, RowChoice | undefined>, place: number) => void;
  /** Called to open the choice among all candidates for a row, with its place in the section. */
  onPick: (row: ComparedRow, place: number) => void;
  /** Write the given rows. A returned string is a refusal the confirmation shows. */
  onWrite: (rows: ReadonlyArray<ComparedRow>) => Promise<string | void>;
};
