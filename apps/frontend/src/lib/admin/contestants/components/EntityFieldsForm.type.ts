import type { SvelteHTMLElements } from 'svelte/elements';
import type { FormStatus } from '#lib/admin/components/formActions/index.ts';
import type { AdminContestantEntity, VoterVisibility } from '#lib/api/adminWriter.ts';
import type { ContestantFormSend } from '../contestantWrite.type';

export type EntityFieldsFormProps = SvelteHTMLElements['form'] & {
  /** The entity as the page loaded it. */
  entity: AdminContestantEntity;
  /** The contestant's name as the page shows it. */
  name: string;
  /** How many confirmed nominations lose their confirmation when the contestant loses its. @default 0 */
  confirmedUnder?: number;
  /** What decides whether voters see the contestant besides its confirmation. Without it no note is shown. */
  visibility?: VoterVisibility;
  /** Whether the last save was refused because the entity had changed. The page then passes the entity as it now is. */
  changed?: boolean;
  /** Gives each form its Command, and the page the outcome. */
  send: ContestantFormSend;
  /** The outcome of the latest fields save, shown above Save as a visible, dismissible copy. The page announces it from its own live region. */
  status?: FormStatus;
};
