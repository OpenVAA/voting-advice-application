/**
 * perm-branding data-setup project.
 *
 * Invokes setupFromTemplate('perm-branding'), whose writer uploads the brand's assets under the E2E project's branding prefix and writes the `customization` column whole. The spec runs as an anonymous voter, so no session is stored.
 *
 * Prefix: 'e2e-perm-branding-'.
 */

import { test as setup } from '@playwright/test';
import { setupFromTemplate } from '../shared/setupFromTemplate';

setup('import perm-branding dataset', async () => {
  await setupFromTemplate('perm-branding', {
    extraTeardownPrefix: ['test-', 'e2e-perm-']
  });
});
