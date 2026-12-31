/**
 * perm-interactive-info data-setup project.
 *
 * Invokes setupFromTemplate('perm-interactive-info'). The spec exercises the voter questions flow (popup-modal vs static-expander info modes, infoSections, and per-type arguments) with no session, and the Contestant App's question page with the session of a candidate's editor, which this setup stores.
 *
 * Prefix: 'e2e-perm-iinfo-' (matches the template's own externalIdPrefix, perm-interactive-info.ts:46).
 */

import { test as setup } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { INTERACTIVE_INFO_EDITOR } from '../../utils/permInteractiveInfoData';
import { storeEditorSessions } from '../shared/registerAndStoreSession';
import { setupFromTemplate } from '../shared/setupFromTemplate';

setup('import perm-interactive-info dataset and store a candidate session', async ({ browser, baseURL }) => {
  setup.setTimeout(TIMEOUTS.testMax);

  await setupFromTemplate('perm-interactive-info', {
    extraTeardownPrefix: ['test-', 'e2e-perm-']
  });
  await storeEditorSessions(browser, baseURL, [INTERACTIVE_INFO_EDITOR]);
});
