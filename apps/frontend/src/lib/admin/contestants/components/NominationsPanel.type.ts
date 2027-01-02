import type { NominationPanelElement } from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { NominationChoices } from '#lib/admin/nominations/nominationDraft.ts';
import type { ContestantFormSend } from '../contestantWrite.type';

export type NominationsPanelProps = SvelteHTMLElements['section'] & {
  /** The contestant's nominations with their parents' status, or null when they could not be read. */
  nominations: ReadonlyArray<NominationPanelElement> | null;
  /** Whether the contestant is confirmed, which decides when voters see a confirmed nomination. */
  entityConfirmed: boolean;
  /** Whether the caller holds `nomination.confirm`. Without it the panel confirms nothing. */
  mayConfirm: boolean;
  /** The entity. */
  entityId: string;
  /** The entity's type, which decides what a parent is called and whether there is one. */
  entityType: EntityType;
  /** The contestant's name, which the confirmations name. */
  contestantName: string;
  /** What a nomination can be made of, for a caller who may add, edit and remove them. Without it the panel offers none of the three. */
  choices?: NominationChoices | null;
  /** What the symbol and the confirmation of a row are written with, which only a contestant's page has. Without them a nomination is confirmed and given its symbol in the dialog alone. */
  rowForms?: {
    /** Gives each form its Command, and the page the outcome. */
    send: ContestantFormSend;
    /** The address of the Pending tasks queue narrowed to a nomination's requested parent, where the request is resolved. */
    pendingTasksHref: (nomination: NominationPanelElement) => string;
    /** Whether the last write by one of the forms was refused because a nomination had changed. The page then passes the nominations as they now are. */
    changed: boolean;
  };
  /** Called after a nomination was added, edited or removed in a dialog and the page's data read again, with the sentence that says so. */
  onSaved?: (message: string) => void;
};
