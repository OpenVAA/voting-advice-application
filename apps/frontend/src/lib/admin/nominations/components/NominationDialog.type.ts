import type { EntityType } from '@openvaa/data';
import type { NominationChoices } from '../nominationDraft';

export type NominationDialogProps = {
  /** What can be chosen. */
  choices: NominationChoices;
  /** The nominated entity. */
  entity: { type: EntityType; id: string };
  /** Whether the caller may confirm nominations. */
  mayConfirm: boolean;
  /** Called after the nomination was saved and the page's data read again, with the sentence that says so. */
  onSaved: (message: string) => void;
};
