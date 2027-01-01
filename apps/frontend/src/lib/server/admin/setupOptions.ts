import { supportedLocaleCodes } from '@openvaa/app-shared';
import type { SetupOptions } from '#lib/admin/setup/projectSetup.ts';

/** What the setup offers in this deployment: every language of the pool. */
export function setupOptions(): SetupOptions {
  return { pool: supportedLocaleCodes() };
}
