/**
 * perm-front-page data-setup project.
 *
 * Invokes setupFromTemplate('perm-front-page'), whose writer uploads the front-page assets (posters, share image, partner logos) under the E2E project's branding prefix and writes the `customization` column whole, and whose settings turn on the front-page steps, the intro skip and the share action. The spec runs as an anonymous visitor, so no session is stored.
 *
 * Prefix: 'e2e-perm-front-page-'.
 */

import { test as setup } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { setupFromTemplate } from '../shared/setupFromTemplate';

setup('import perm-front-page dataset', async () => {
  setup.setTimeout(TIMEOUTS.testMax);

  await setupFromTemplate('perm-front-page', {
    extraTeardownPrefix: ['test-', 'e2e-perm-']
  });
});
