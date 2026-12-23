/**
 * perm-question-drafts data-teardown project.
 *
 * Removes what `data-setup-perm-question-drafts` left: the candidate's editor and the project admin, with their grants and their storage-state files, and every row under `e2e-perm-qdrafts-`, with an assertion that the delete accounted for all of them and left none.
 *
 * `runTeardown` deletes the seeded rows and not the auth users, so the users are unregistered here by their addresses; a user left behind would hold a real editor or admin grant under a known password.
 */

import { expect, test as teardown } from '@playwright/test';
import fs from 'fs';
import { CANDIDATE_EDITOR, DRAFTS_ADMIN, QUESTION_DRAFTS_PREFIX } from '../../utils/permQuestionDraftsData';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { runTeardownAsserted } from '../shared/assertTeardown';
import { removeEditorSessions } from '../shared/registerAndStoreSession';

// A plain string literal: the Playwright configuration reads it from this file's text to check that no two teardowns own overlapping prefixes.
const PREFIX = 'e2e-perm-qdrafts-';

teardown('delete perm-question-drafts dataset', async () => {
  expect(PREFIX, 'the prefix deleted here is the one the dataset is seeded under').toBe(QUESTION_DRAFTS_PREFIX);

  const client = new SupabaseAdminClient();
  await removeEditorSessions(client, [CANDIDATE_EDITOR]);
  await client.unregisterUser(DRAFTS_ADMIN.email);
  fs.rmSync(DRAFTS_ADMIN.storageStatePath, { force: true });

  await runTeardownAsserted(PREFIX, client);
});
