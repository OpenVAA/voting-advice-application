import type { NominationPanelElement } from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { NominationChoices, NominationDraft, NominationDraftField } from '../nominationDraft';

export type NominationFieldsProps = {
  /** What can be chosen. */
  choices: NominationChoices;
  /** The nominated entity's type. */
  type: EntityType;
  /** The choices made so far, bindable. */
  draft: NominationDraft;
  /** Whether the entity can be left without a nomination. Then only the election is asked for until one is chosen. @default false */
  optional?: boolean;
  /** Whether the caller may confirm nominations. */
  mayConfirm: boolean;
  /** Whether saving takes the stored nomination's confirmation away, as an edit by a caller who may not confirm does. The fields then say so. @default false */
  loseConfirmation?: boolean;
  /** The stored nomination being edited, which says whether its parent is confirmed and how many are confirmed under it. */
  stored?: NominationPanelElement;
  /** The name of the parent the stored nomination asks for, when it asks for one. */
  requested?: string;
  /** The fields that were left empty, which say so. */
  missing?: ReadonlyArray<NominationDraftField>;
  /** The start of the controls' ids, each followed by a dash and the field. */
  id: string;
  /** The start of the controls' `data-testid`s, each followed by a dash and the field. */
  testId: string;
  /** Called after every choice. */
  onChange?: () => void;
};
