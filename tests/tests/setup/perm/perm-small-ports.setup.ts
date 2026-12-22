/**
 * perm-small-ports data-setup project.
 *
 * Invokes setupFromTemplate('perm-small-ports'). The spec answers the questions as an anonymous voter, so no session is stored.
 *
 * Prefix: 'e2e-perm-small-ports-'.
 */

import { test as setup } from '@playwright/test';
import { setupFromTemplate } from '../shared/setupFromTemplate';

setup('import perm-small-ports dataset', async () => {
  await setupFromTemplate('perm-small-ports', {
    extraTeardownPrefix: ['test-', 'e2e-perm-']
  });
});
