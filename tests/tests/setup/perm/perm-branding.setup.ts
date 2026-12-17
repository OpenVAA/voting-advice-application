/**
 * perm-branding data-setup project.
 *
 * Invokes setupFromTemplate('perm-branding'), whose writer uploads the brand's assets under the E2E project's branding prefix and writes the `customization` column whole. The spec runs as an anonymous voter, so no session is stored.
 *
 * Prefix: 'e2e-perm-branding-'.
 */

import { test as setup } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { setupFromTemplate } from '../shared/setupFromTemplate';

setup('import perm-branding dataset', async () => {
  setup.setTimeout(TIMEOUTS.testMax);

  await setupFromTemplate('perm-branding', {
    extraTeardownPrefix: ['test-', 'e2e-perm-']
  });
});
