/**
 * perm-interactive-info data-teardown project.
 *
 * Scoped to PREFIX='e2e-perm-iinfo-' (matches the template's own externalIdPrefix, perm-interactive-info.ts:46). Unregisters the candidate's editor, whose session the setup stored.
 */

import { test as teardown } from '@playwright/test';
import { INTERACTIVE_INFO_EDITOR } from '../../utils/permInteractiveInfoData';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { runTeardownAsserted } from '../shared/assertTeardown';

const PREFIX = 'e2e-perm-iinfo-';

teardown('delete perm-interactive-info dataset', async () => {
  const client = new SupabaseAdminClient();
  await client.unregisterUser(INTERACTIVE_INFO_EDITOR.email);
  await runTeardownAsserted(PREFIX, client);
});
