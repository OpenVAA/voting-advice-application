/**
 * perm-candidate-editing data-setup project: the candidate-editing dataset, and one stored session for its candidate's editor.
 *
 * It seeds the `perm-candidate-editing` template into the suite's project, then registers the editor of the one candidate through the shared session helper. The editor has accepted the terms of use, so signing in sends the user straight to the candidate's home, and the session is stored only once that home's status message has rendered.
 *
 * What it leaves behind: the dataset's rows under `e2e-perm-candidate-editing-`, the settings row replaced with the template's, one auth user holding one editor grant, and one storage-state file. The session is this dataset's own: nothing but the specs in `perm-candidate-editing/` reads it, so they may edit and save under it. `data-teardown-perm-candidate-editing` removes all of it.
 *
 * `extraTeardownPrefix: ['test-', 'e2e-perm-']` clears the rows an earlier link of the chain may still hold while its own teardown runs.
 */

import { test as setup } from '@playwright/test';
import { TIMEOUTS } from '../../helpers';
import { EDITORS } from '../../utils/permCandidateEditingData';
import { storeEditorSessions } from '../shared/registerAndStoreSession';
import { setupFromTemplate } from '../shared/setupFromTemplate';

setup('import perm-candidate-editing dataset + store a session for its editor', async ({ browser, baseURL }) => {
  // A sign-in through the login form follows the seed; the Contestant App's first load can be slow.
  setup.setTimeout(TIMEOUTS.testMax);

  await setupFromTemplate('perm-candidate-editing', {
    extraTeardownPrefix: ['test-', 'e2e-perm-']
  });

  await storeEditorSessions(browser, baseURL, EDITORS);
});
