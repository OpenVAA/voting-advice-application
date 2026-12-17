import type { SvelteHTMLElements } from 'svelte/elements';
import type { AdminContestantEntity } from '#lib/api/adminWriter.ts';
import type { SubmitFunction } from '$app/forms';

export type EntityFieldsFormProps = SvelteHTMLElements['form'] & {
  /** The entity as the page loaded it. */
  entity: AdminContestantEntity;
  /** Whether the last save was refused because the entity had changed. The page then passes the entity as it now is. */
  changed?: boolean;
  /** The enhance callback of the form. */
  submit: SubmitFunction;
  /** The outcome of the latest fields save, shown above Save as a visible, dismissible copy. The page announces it from its own live region. */
  status?: string;
  /** The tone of `status`. @default 'success' */
  statusTone?: 'success' | 'error';
  /** What a dismissal of `status` hides, new per save so that an identical outcome shows again. */
  statusKey?: unknown;
};
