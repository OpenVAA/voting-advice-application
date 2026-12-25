import type { ServedEntityType } from '@openvaa/app-shared';

/**
 * What tells whether an action is asked for the same contestants as before, in whatever order they were selected.
 * @param type - The contestants' type.
 * @param ids - The contestants.
 */
export function selectionKey(type: ServedEntityType, ids: ReadonlyArray<string>): string {
  return [type, ...[...ids].sort()].join();
}

/** The most contestants asked for codes in one request, so that a failure on the way leaves the codes made before it. */
export const CODES_BATCH_SIZE = 200;
