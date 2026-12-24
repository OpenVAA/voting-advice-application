/**
 * perm-question-weights data-setup project.
 *
 * Invokes setupFromTemplate('perm-question-weights'). The spec answers the questions as an anonymous voter, so no session is stored.
 *
 * Prefix: 'e2e-perm-weights-'.
 */

import { test as setup } from '@playwright/test';
import { setupFromTemplate } from '../shared/setupFromTemplate';

setup('import perm-question-weights dataset', async () => {
  await setupFromTemplate('perm-question-weights', {
    extraTeardownPrefix: ['test-', 'e2e-perm-']
  });
});
