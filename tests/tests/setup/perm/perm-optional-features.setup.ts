/**
 * perm-optional-features data-setup project.
 *
 * Invokes setupFromTemplate('perm-optional-features'). The spec answers the questions as an anonymous voter, so no session is stored.
 *
 * Prefix: 'e2e-perm-optional-features-'.
 */

import { test as setup } from '@playwright/test';
import { setupFromTemplate } from '../shared/setupFromTemplate';

setup('import perm-optional-features dataset', async () => {
  await setupFromTemplate('perm-optional-features', {
    extraTeardownPrefix: ['test-', 'e2e-perm-']
  });
});
