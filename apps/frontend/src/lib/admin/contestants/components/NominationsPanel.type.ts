import type { NominationPanelElement, ServedEntityType } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { SubmitFunction } from '$app/forms';

export type NominationsPanelProps = SvelteHTMLElements['section'] & {
  /** The contestant's nominations with their parents' status, or null when they could not be read. */
  nominations: ReadonlyArray<NominationPanelElement> | null;
  /** Whether the contestant is confirmed, which decides when voters see a confirmed nomination. */
  entityConfirmed: boolean;
  /** Whether the caller holds `nomination.confirm`. Without it the panel is read-only. */
  mayConfirm: boolean;
  /** The contestant's type, which decides whether a parent is a party or an alliance. */
  entityType: ServedEntityType;
  /** The contestant's name, which the confirmations name. */
  contestantName: string;
  /** The address of the Pending tasks queue narrowed to a nomination's requested parent, where the request is resolved. */
  pendingTasksHref: (nomination: NominationPanelElement) => string;
  /** Whether the last nomination write was refused because a nomination had changed. The page then passes the nominations as they now are. */
  changed?: boolean;
  /** The enhance callback of every form of the panel. */
  submit: SubmitFunction;
};
