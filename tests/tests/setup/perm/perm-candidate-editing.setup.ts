/**
 * perm-candidate-editing data-setup project: the candidate-editing dataset, one stored session for its candidate's editor, and one for a project admin who acts as the candidate.
 *
 * It seeds the `perm-candidate-editing` template into the suite's project, then registers the editor of the one candidate through the shared session helper. The editor has accepted the terms of use, so signing in sends the user straight to the candidate's home, and the session is stored only once that home's status message has rendered. Then it registers a project admin of the suite's project, with no editor grant, signs it in through the Admin App's login form and stores that session once the Admin App's home is shown.
 *
 * What it leaves behind: the dataset's rows under `e2e-perm-candidate-editing-`, the settings row replaced with the template's, one auth user holding one editor grant, one auth user holding one project admin grant, and two storage-state files. The sessions are this dataset's own: nothing but the specs in `perm-candidate-editing/` reads them, so they may edit and save under them. `data-teardown-perm-candidate-editing` removes all of it.
 *
 * `extraTeardownPrefix: ['test-', 'e2e-perm-']` clears the rows an earlier link of the chain may still hold while its own teardown runs.
 */

import { test as setup } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { createAdminLoginPage } from '../../fixtures/admin/adminLoginPage.fixture';
import { TIMEOUTS } from '../../helpers';
import { ACT_AS_ADMIN, EDITORS } from '../../utils/permCandidateEditingData';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { storeEditorSessions } from '../shared/registerAndStoreSession';
import { setupFromTemplate } from '../shared/setupFromTemplate';

setup('import perm-candidate-editing dataset + store a session for its editor', async ({ browser, baseURL }) => {
  // A sign-in through the login form follows the seed; the Contestant App's first load can be slow.
  setup.setTimeout(TIMEOUTS.testMax);

  await setupFromTemplate('perm-candidate-editing', {
    extraTeardownPrefix: ['test-', 'e2e-perm-']
  });

  await storeEditorSessions(browser, baseURL, EDITORS);

  // A user left by an interrupted run would collide as "User already exists".
  const client = new SupabaseAdminClient();
  await client.unregisterUser(ACT_AS_ADMIN.email);
  await client.forceRegisterAdmin(ACT_AS_ADMIN.email, ACT_AS_ADMIN.password);
  fs.mkdirSync(path.dirname(ACT_AS_ADMIN.storageStatePath), { recursive: true });
  const context = await browser.newContext({ baseURL });
  try {
    const page = await context.newPage();
    const login = createAdminLoginPage(page);
    await login.goToPage();
    await login.login(ACT_AS_ADMIN.email, ACT_AS_ADMIN.password);
    await login.expectAdminHome();
    await context.storageState({ path: ACT_AS_ADMIN.storageStatePath });
  } finally {
    await context.close();
  }
});
