/**
 * The unit-test stand-in of `virtual:openvaa/admin-extension-server`: an empty, frozen page registry with no prototype, no action and no project selection.
 */
import type { Action, ServerLoadEvent } from '@sveltejs/kit';

export const pages: Readonly<
  Record<string, { load?: (event: ServerLoadEvent) => unknown; actions?: Record<string, Action> }>
> = Object.freeze(Object.create(null));
export const actionNames: ReadonlyArray<string> = Object.freeze([]);
export const hasProjectSelection = false;
