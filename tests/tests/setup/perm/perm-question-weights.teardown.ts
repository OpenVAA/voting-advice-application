/**
 * perm-question-weights data-teardown project.
 *
 * Scoped to PREFIX='e2e-perm-weights-'. The dataset registers no user and writes no customization, so its rows are all there is to delete.
 */

import { test as teardown } from '@playwright/test';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { runTeardownAsserted } from '../shared/assertTeardown';

const PREFIX = 'e2e-perm-weights-';

teardown('delete perm-question-weights dataset', async () => {
  const client = new SupabaseAdminClient();
  await runTeardownAsserted(PREFIX, client);
});
