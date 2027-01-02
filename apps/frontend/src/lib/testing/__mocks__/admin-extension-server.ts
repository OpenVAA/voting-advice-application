/**
 * The unit-test stand-in of `virtual:openvaa/admin-extension-server`: an empty, frozen page registry with no prototype, and no action.
 */
import type { Action, ServerLoadEvent } from '@sveltejs/kit';

export const pages: Readonly<
  Record<string, { load?: (event: ServerLoadEvent) => unknown; actions?: Record<string, Action> }>
> = Object.freeze(Object.create(null));
export const actionNames: ReadonlyArray<string> = Object.freeze([]);
