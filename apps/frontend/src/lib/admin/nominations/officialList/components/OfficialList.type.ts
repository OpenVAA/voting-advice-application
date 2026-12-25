import type { OfficialListData } from '../officialList.type';

export type OfficialListProps = {
  /** What a list is compared with. */
  data: OfficialListData;
  /** The key the mapping is remembered under, one per project. */
  storageKey: string;
};
