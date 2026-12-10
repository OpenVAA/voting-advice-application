import type { EntityNames, ServedEntityType } from '@openvaa/app-shared';
import type { SvelteHTMLElements } from 'svelte/elements';
import type { RequestNameChangeResult } from '#lib/api/base/dataWriter.type.ts';
import type { EntityProfileFieldValues } from '#lib/contestant/components/entityProfileFields/index.ts';
import type { EntityNoticesState } from '#lib/contestant/utils/entityNotices.svelte.ts';
import type { NameState } from '#lib/contestant/utils/nameRule.ts';

export type NameChangeRequestProps = SvelteHTMLElements['div'] & {
  /**
   * The type of the entity whose names are asked for: a candidate asks for a first and last name, an organization for a name and a short name by locale.
   */
  type: ServedEntityType;
  /**
   * The names the entity holds now, which the dialog shows when no request is pending.
   */
  currentNames: EntityProfileFieldValues;
  /**
   * The state of the entity's name fields. A request is offered only in `locked-confirmed`.
   */
  nameState: NameState;
  /**
   * Whether contestant editing is locked, under which the backend refuses a request, so none is offered.
   */
  editingLocked: boolean;
  /**
   * Whether an administrator acts as the entity: the pending request and the notices are shown, and nothing is offered.
   */
  actAs: boolean;
  /**
   * The entity's pending request and decided notices, from `createEntityNotices`. The component reads them again after a request and dismisses through them.
   */
  notices: EntityNoticesState;
  /**
   * Sends a request for the names, as `DataWriter.requestNameChange` does for the entity.
   */
  requestNameChange: (names: EntityNames) => Promise<RequestNameChangeResult>;
  /**
   * Called when the backend refuses a request because the entity's state differs from what the page shows: editing has been locked, or the entity is no longer confirmed. @default undefined
   */
  onStale?: () => unknown;
};
