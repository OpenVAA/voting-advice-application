/**
 * perm-branding-editor data-setup project.
 *
 * Invokes setupFromTemplate('perm-branding-editor'). The template declares no customization, so the setup empties the `customization` column and removes the project's branding objects: the spec starts from the default brand. The spec makes and removes its own users, so no session is stored.
 *
 * Prefix: 'e2e-perm-brand-editor-'.
 */

import { test as setup } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { setupFromTemplate } from '../shared/setupFromTemplate';

setup('import perm-branding-editor dataset', async () => {
  setup.setTimeout(TIMEOUTS.testMax);

  await setupFromTemplate('perm-branding-editor', {
    extraTeardownPrefix: ['test-', 'e2e-perm-']
  });
});
