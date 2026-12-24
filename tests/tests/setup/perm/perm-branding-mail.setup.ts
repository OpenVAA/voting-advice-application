/**
 * perm-branding-mail data-setup project.
 *
 * Invokes setupFromTemplate('perm-branding-mail'). The template brands the project with the `perm-branding` theme, a raster light logo and an app name per locale, which the writer stores after removing the project's earlier branding objects. The spec makes and removes its own users, so no session is stored.
 *
 * Prefix: 'e2e-perm-brand-mail-'.
 */

import { test as setup } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { setupFromTemplate } from '../shared/setupFromTemplate';

setup('import perm-branding-mail dataset', async () => {
  setup.setTimeout(TIMEOUTS.testMax);

  await setupFromTemplate('perm-branding-mail', {
    extraTeardownPrefix: ['test-', 'e2e-perm-']
  });
});
