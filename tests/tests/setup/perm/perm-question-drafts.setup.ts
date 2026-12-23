/**
 * perm-question-drafts data-setup project: the question-drafts dataset with its drafts in place, one stored session for its candidate's editor, and one for a project admin.
 *
 * It seeds the `perm-question-drafts` template into the suite's project with every question and category published and the candidate's answers to all six questions, then turns `qu-draft-1`, `qu-info-draft` and `qc-draft` into drafts with the service role: an answer to a draft, or to a question in a draft category, is refused by every writer, so the drafts are written after the answers. It asserts that exactly those three rows are drafts and that the candidate's six answers are still stored. Then it registers the candidate's editor through the shared session helper, and a project admin with no editor grant, signed in through the Admin App's login form, and stores both sessions.
 *
 * What it leaves behind: the dataset's rows under `e2e-perm-qdrafts-`, the settings row replaced with the template's, one auth user holding one editor grant, one auth user holding one project admin grant, and two storage-state files that nothing but `perm-question-drafts.spec.ts` reads. `data-teardown-perm-question-drafts` removes all of it.
 *
 * `extraTeardownPrefix: ['test-', 'e2e-perm-']` clears the rows an earlier link of the chain may still hold while its own teardown runs.
 */

import { expect, test as setup } from '@playwright/test';
import fs from 'fs';
import path from 'path';
import { createAdminLoginPage } from '../../fixtures/admin/adminLoginPage.fixture';
import { TIMEOUTS } from '../../helpers';
import {
  CANDIDATE_EDITOR,
  DRAFTS_ADMIN,
  DRAFTS_QUESTIONS,
  expectedStoredDrafts,
  readCandidateAnswerKeys,
  readStoredDrafts,
  SEEDED_DRAFT_STATE,
  setDraftState
} from '../../utils/permQuestionDraftsData';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { storeEditorSessions } from '../shared/registerAndStoreSession';
import { setupFromTemplate } from '../shared/setupFromTemplate';

setup(
  'import perm-question-drafts dataset, turn its drafts, and store the candidate and admin sessions',
  async ({ browser, baseURL }) => {
    // Two sign-ins through login forms follow the seed; the first load of each app can be slow.
    setup.setTimeout(TIMEOUTS.testMax);

    await setupFromTemplate('perm-question-drafts', {
      extraTeardownPrefix: ['test-', 'e2e-perm-']
    });

    const client = new SupabaseAdminClient();
    await setDraftState(SEEDED_DRAFT_STATE, client);
    expect(await readStoredDrafts(client), 'exactly the three seeded drafts are drafts').toEqual(
      expectedStoredDrafts(SEEDED_DRAFT_STATE)
    );
    const { answered, questionIds } = await readCandidateAnswerKeys(client);
    const allQuestionIds = Object.values(DRAFTS_QUESTIONS).map(({ externalId }) => questionIds[externalId]);
    expect(allQuestionIds.every(Boolean), 'every question of the dataset is stored').toBe(true);
    expect(answered, 'the candidate keeps an answer to each of the six questions').toEqual([...allQuestionIds].sort());

    await storeEditorSessions(browser, baseURL, [CANDIDATE_EDITOR]);

    // A user left by an interrupted run would collide as "User already exists".
    await client.unregisterUser(DRAFTS_ADMIN.email);
    await client.forceRegisterAdmin(DRAFTS_ADMIN.email, DRAFTS_ADMIN.password);
    fs.mkdirSync(path.dirname(DRAFTS_ADMIN.storageStatePath), { recursive: true });
    const context = await browser.newContext({ baseURL });
    try {
      const page = await context.newPage();
      const login = createAdminLoginPage(page);
      await login.goToPage();
      await login.login(DRAFTS_ADMIN.email, DRAFTS_ADMIN.password);
      await login.expectAdminHome();
      await context.storageState({ path: DRAFTS_ADMIN.storageStatePath });
    } finally {
      await context.close();
    }
  }
);
