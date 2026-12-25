import type { ListLabels } from '../listLabels';
import type { ListComparison } from '../officialList.type';

export type AbsentSectionProps = {
  /** The nominations no row of the list is of. */
  absent: ListComparison['absent'];
  /** The names of what the list was compared with. */
  labels: ListLabels;
  /** Whether a comparison or a write is under way. */
  busy: boolean;
  /** Remove the confirmation of the given nominations. A returned string is a refusal the confirmation shows. */
  onUnconfirm: (rows: ListComparison['absent']) => Promise<string | void>;
};
