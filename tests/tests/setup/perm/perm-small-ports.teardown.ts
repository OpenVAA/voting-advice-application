/**
 * perm-small-ports data-teardown project.
 *
 * Scoped to PREFIX='e2e-perm-small-ports-'. The dataset registers no user and writes no customization, so its rows are all there is to delete.
 */

import { test as teardown } from '@playwright/test';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { runTeardownAsserted } from '../shared/assertTeardown';

const PREFIX = 'e2e-perm-small-ports-';

teardown('delete perm-small-ports dataset', async () => {
  const client = new SupabaseAdminClient();
  await runTeardownAsserted(PREFIX, client);
});
