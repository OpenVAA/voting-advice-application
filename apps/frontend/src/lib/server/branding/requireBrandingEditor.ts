import { log } from '@openvaa/app-shared';
import { fail } from '@sveltejs/kit';
import { createAdminWriter } from '#lib/api/adminWriter.ts';
import { requireAdminAction } from '#lib/server/admin/requireAdminAction.ts';
import { LOG_PREFIX } from './brandingSave';
import type { ActionFailure } from '@sveltejs/kit';
import type { BrandingActionFailure } from '#lib/admin/branding/brandingAction.type.ts';

/**
 * The gate of every branding form action: the Admin App's admin decision, then the permission the `app_settings` table's own policies ask, `project.edit_app_settings`.
 *
 * The admin decision is the shared one, `requireAdminAction`, so what "admin" means stays one definition: a verified session, the admin role and `project.edit_questions` on this project. The table's permission is asked after it rather than in its place, because the writes this gate fronts are the ones RLS decides by that permission. Every grant the Admin App admits holds both permissions, so the second question refuses nobody the first admits today; it keeps the action's answer the same as the database's should the grants ever diverge.
 *
 * Call it first in the action, before the form body is read: the order is the property.
 * @param source.fetch - The action's request-scoped `fetch`.
 * @param source.locals - The action's `event.locals`.
 * @returns `fail(401, { type: 'forbidden' })` for a missing or unverifiable session, `fail(403, { type: 'forbidden' })` for a caller without the admin decision or the permission, or for a permission that cannot be asked, which is also logged, and `undefined` for a holder.
 */
export async function requireBrandingEditor({
  fetch,
  locals
}: {
  fetch: Fetch;
  locals: App.Locals;
}): Promise<ActionFailure<BrandingActionFailure> | undefined> {
  const denied = await requireAdminAction({ fetch, locals });
  if (denied) return fail(denied.status === 401 ? 401 : 403, { type: 'forbidden' });
  let mayEdit = false;
  try {
    mayEdit = await createAdminWriter({ fetch, locals }).callerMayOnProject('project.edit_app_settings');
  } catch {
    log.error(`${LOG_PREFIX} The permission check did not complete.`, { call: 'user_can' });
  }
  return mayEdit ? undefined : fail(403, { type: 'forbidden' });
}
