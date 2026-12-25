import type { ListLabels } from '../listLabels';
import type { ListComparison, OfficialListData, ValueField } from '../officialList.type';

export type UnknownValuesProps = {
  /** The texts, by field. */
  valueTexts: ListComparison['valueTexts'];
  /** What the list was compared with. */
  data: OfficialListData;
  /** The names of what the list was compared with. */
  labels: ListLabels;
  /** Called with a text's key and the id chosen for it, an empty one for no party, or undefined to drop the choice. */
  onChoose: (field: ValueField, key: string, id: string | undefined) => void;
};
