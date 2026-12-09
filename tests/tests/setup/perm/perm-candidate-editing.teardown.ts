/**
 * perm-candidate-editing data-teardown project.
 *
 * Removes what `data-setup-perm-candidate-editing` left: the two auth users the setup registered, the candidate's editor and the act-as admin, with their grants and their storage-state files; every row under `e2e-perm-candidate-editing-`, with an assertion that the delete accounted for all of them and left none. The answers the specs wrote are a column of the candidate's row and go with it.
 *
 * `runTeardown` deletes the seeded rows and not the auth users, so the users are unregistered here by their addresses; a user left behind would hold a real editor or admin grant under a known password.
 */

import { expect, test as teardown } from '@playwright/test';
import fs from 'fs';
import { ACT_AS_ADMIN, CANDIDATE_EDITING_PREFIX, EDITORS } from '../../utils/permCandidateEditingData';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { runTeardownAsserted } from '../shared/assertTeardown';
import { removeEditorSessions } from '../shared/registerAndStoreSession';

// A plain string literal: the Playwright configuration reads it from this file's text to check that no two teardowns own overlapping prefixes.
const PREFIX = 'e2e-perm-candidate-editing-';

teardown('delete perm-candidate-editing dataset', async () => {
  expect(PREFIX, 'the prefix deleted here is the one the dataset is seeded under').toBe(CANDIDATE_EDITING_PREFIX);

  const client = new SupabaseAdminClient();
  await removeEditorSessions(client, EDITORS);
  await client.unregisterUser(ACT_AS_ADMIN.email);
  fs.rmSync(ACT_AS_ADMIN.storageStatePath, { force: true });

  await runTeardownAsserted(PREFIX, client);
});
