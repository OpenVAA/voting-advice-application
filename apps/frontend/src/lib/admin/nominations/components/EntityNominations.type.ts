import type { NominationPanelElement } from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { NominationChoices } from '../nominationDraft';

export type EntityNominationsProps = {
  /** What the page's load read of the nominations. */
  data: {
    nominations: Array<NominationPanelElement> | null;
    choices: NominationChoices | null;
    mayEdit: boolean;
    mayConfirm: boolean;
  };
  /** The entity's type. */
  type: EntityType;
  /** The entity's name. */
  name: string;
  /** Whether the entity is confirmed. */
  confirmed: boolean;
};
