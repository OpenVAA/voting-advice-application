import { defineContext } from '../utils/defineContext';
import type { AdminContext } from './adminContext.type';

/**
 * The Admin App's context key with its guarded `get`/`init` pair. `initAdminContext()` sets it.
 *
 * It is kept apart from the context's class so that a component exported beside those of the other apps, such as the header's `AdminTopBarActions`, reads the context without importing the class and, through it, the admin writer into the voter app's bundle.
 */
export const adminContext = defineContext<AdminContext>('Admin');

/**
 * Return the Admin App's context, set by `initAdminContext()` in an ancestor. Must be called during component initialisation.
 */
export function getAdminContext(): AdminContext {
  return adminContext.get();
}
