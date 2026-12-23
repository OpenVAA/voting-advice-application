/**
 * The server half of the one dispatcher of a downstream's Admin pages, `/admin/[<project>/]ext/<page>[/<rest>]`.
 *
 * The pages come from the server registry the admin-extension Vite plugin builds from the overlay's `admin/pages/`. A page is looked up as an own key of that registry, which has no prototype, so a name that is not a registered page, `constructor` included, answers 404.
 *
 * The load waits for the protected layout's admission before anything else. A caller it does not admit is answered `{ ext: null }` and no downstream code runs; an admitted one gets `{ ext }`, the page's `load` answer, or `{}` when it has none or answers nothing.
 *
 * Form actions run with no layout load, so every action is wrapped in the admin gate, which runs before the page's action and before the form is read. The action set is every page's action names, built once from the registry; an action the current page does not have as an own key answers `fail(404)` in the admin actions' refusal shape.
 */

import { error, fail } from '@sveltejs/kit';
import { actionNames, pages } from 'virtual:openvaa/admin-extension-server';
import { t } from '#lib/i18n/index.ts';
import { requireAdminAction } from '#lib/server/admin/requireAdminAction.ts';
import type { Action, RequestEvent } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';

export async function load(event: Parameters<PageServerLoad>[0]) {
  const { admitted } = await event.parent();
  const page = pageFor(event.params.extPage);
  if (!page) error(404, t('error.404'));
  if (!admitted) return { ext: null };
  return { ext: ((await page.load?.(event)) ?? {}) as Record<string, unknown> };
}

export const actions: Record<string, Action> = Object.fromEntries(actionNames.map((name) => [name, gated(name)]));

/** The registered page of that name, or `undefined`. */
function pageFor(name: string) {
  return Object.hasOwn(pages, name) ? pages[name] : undefined;
}

/**
 * The named action `name`, behind the admin gate.
 * @param name - The action's name.
 * @returns The action.
 */
function gated(name: string): Action {
  return async (event: RequestEvent) => {
    const denied = await requireAdminAction(event);
    if (denied) return denied;
    const own = pageFor(event.params.extPage ?? '')?.actions;
    const action = own && Object.hasOwn(own, name) ? own[name] : undefined;
    return action ? action(event) : fail(404, { type: 'error' as const, error: 'Not found' });
  };
}
