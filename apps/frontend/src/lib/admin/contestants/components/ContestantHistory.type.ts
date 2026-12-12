import type { ContestantHistoryEntry } from '@openvaa/app-shared';
import type { EntityType } from '@openvaa/data';
import type { SvelteHTMLElements } from 'svelte/elements';

export type ContestantHistoryProps = SvelteHTMLElements['div'] & {
  /** The audit entries, newest first. */
  history: ReadonlyArray<ContestantHistoryEntry>;
  /** The type of the entity the entries were recorded on, which some action labels name. Default: `'organization'`. */
  entityType?: EntityType;
};
