/**
 * perm-content-pages data-setup project.
 *
 * Invokes setupFromTemplate('perm-content-pages'), whose writer uploads the voter and Admin App posters under the E2E project's branding prefix and writes the `customization` column whole. The spec runs as an anonymous visitor, so no session is stored.
 *
 * Prefix: 'e2e-perm-content-'.
 */

import { test as setup } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { setupFromTemplate } from '../shared/setupFromTemplate';

setup('import perm-content-pages dataset', async () => {
  setup.setTimeout(TIMEOUTS.testMax);

  await setupFromTemplate('perm-content-pages', {
    extraTeardownPrefix: ['test-', 'e2e-perm-']
  });
});
