import path from 'path';
import { TEST_PASSWORD } from './testCredentials';
import { TESTS_DIR } from './testsDir';
import { permEditor } from '../setup/shared/registerAndStoreSession';
import type { PermEditor } from '../setup/shared/registerAndStoreSession';

/**
 * The candidate-editing dataset as the suite names it: the rows of the `perm-candidate-editing` template a test addresses, what they are shown with, and the one user that edits its candidate.
 *
 * The dataset is seeded by `data-setup-perm-candidate-editing` and removed by `data-teardown-perm-candidate-editing`. It holds one candidate with one nomination under no parent and no answers, two info categories and two opinion categories. The candidate's editor has accepted the terms of use and edits that one candidate alone, so signing in lands on the candidate's home. A project admin of the suite's project, who edits nothing of its own, acts as the candidate in the Contestant App.
 *
 * The values are literals that repeat `packages/dev-seed/src/templates/e2e/perm/perm-candidate-editing.ts`, so that a change to the template cannot make this module throw at import. A drifted external id fails the setup's registration or a state step by name, and a drifted label fails the test that reads it.
 *
 * SECURITY: the emails are local, E2E-only address on the `test.openvaa.local` domain, registered against a local Supabase instance alone.
 */

/** The `external_id` prefix of every row of the dataset, and the prefix its teardown deletes. */
export const CANDIDATE_EDITING_PREFIX = 'e2e-perm-candidate-editing-';

/** `external_id` of the dataset's one candidate. */
export const CANDIDATE_EXTERNAL_ID = `${CANDIDATE_EDITING_PREFIX}ca-1`;

/** The candidate's editor: the entity it is registered on, its address and where its session is stored. The session is written by the dataset's setup and removed by its teardown. */
export const CANDIDATE_EDITOR = permEditor('candidate', CANDIDATE_EXTERNAL_ID, 'perm-candidate-editing-candidate.json');

/** The dataset's one editor, as its setup stores the session and its teardown removes it. */
export const EDITORS: ReadonlyArray<PermEditor> = Object.freeze([CANDIDATE_EDITOR]);

/** A project admin of the suite's project with no editor grant, who acts as the candidate: its address, its password and where its session is stored. The setup registers it and stores the session after a sign-in to the Admin App; the teardown removes the user, its grant and the file. */
export const ACT_AS_ADMIN = Object.freeze({
  email: `${CANDIDATE_EDITING_PREFIX}act-as-admin@test.openvaa.local`,
  password: TEST_PASSWORD,
  storageStatePath: path.join(TESTS_DIR, '../playwright/.auth', 'perm-candidate-editing-act-as-admin.json')
});

/** The candidate's first name, as the dataset seeds it and the act-as banner names the candidate. */
export const CANDIDATE_FIRST_NAME = '[CA-1] Editing';

// ---------------------------------------------------------------------------
// The one election, its one constituency and the candidate's nomination.
// ---------------------------------------------------------------------------

/** `external_id` of the one election. */
export const ELECTION_EXTERNAL_ID = `${CANDIDATE_EDITING_PREFIX}el-1`;

/** The name the election is shown with, which heads the nomination editor's card. */
export const ELECTION_NAME = '[EL-1] Editing Election';

/** `external_id` of the one constituency. */
export const CONSTITUENCY_EXTERNAL_ID = `${CANDIDATE_EDITING_PREFIX}co-1`;

/** `external_id` of the candidate's one nomination. */
export const NOMINATION_EXTERNAL_ID = `${CANDIDATE_EDITING_PREFIX}nom-ca-1`;

/** The election symbol the candidate's nomination is seeded with. */
export const SEEDED_ELECTION_SYMBOL = '7';

// ---------------------------------------------------------------------------
// The info questions, in their two categories.
// ---------------------------------------------------------------------------

/** The names the two info categories are shown with, in their order. */
export const INFO_CATEGORY_NAMES = Object.freeze({
  background: '[QC-BG] Background',
  contact: '[QC-CT] Contact'
});

/** `external_id`s of the info questions. */
export const INFO_QUESTION_EXTERNAL_IDS = Object.freeze({
  required: `${CANDIDATE_EDITING_PREFIX}qu-info-req`,
  biography: `${CANDIDATE_EDITING_PREFIX}qu-info-bio`,
  languages: `${CANDIDATE_EDITING_PREFIX}qu-info-lang`,
  site: `${CANDIDATE_EDITING_PREFIX}qu-info-site`
});

/** The labels of the info questions, matched by their bracketed tokens. `required` and `biography` are in the background category, `languages` and `site` in the contact category. */
export const INFO_QUESTION_LABELS = Object.freeze({
  required: /\[qu-info-req\]/,
  biography: /\[qu-info-bio\]/,
  languages: /\[qu-info-lang\]/,
  site: /\[qu-info-site\]/
});

/** The choices of the multiple-choice languages question, by id, with the labels they are shown with. */
export const LANGUAGE_CHOICES = Object.freeze({
  'lang-fi': 'Finnish',
  'lang-sv': 'Swedish',
  'lang-en': 'English',
  'lang-se': 'Sami'
});

// ---------------------------------------------------------------------------
// The opinion questions, in their two categories.
// ---------------------------------------------------------------------------

/** The names the two opinion categories are shown with, in their order. */
export const OPINION_CATEGORY_NAMES = Object.freeze({
  economy: '[QC-A] Economy',
  environment: '[QC-B] Environment'
});

/** `external_id`s of the opinion questions. `a1` alone takes an open answer; `b2` is a multiple choice of one or two values. */
export const OPINION_QUESTION_EXTERNAL_IDS = Object.freeze({
  a1: `${CANDIDATE_EDITING_PREFIX}qu-opin-a-1`,
  a2: `${CANDIDATE_EDITING_PREFIX}qu-opin-a-2`,
  b1: `${CANDIDATE_EDITING_PREFIX}qu-opin-b-1`,
  b2: `${CANDIDATE_EDITING_PREFIX}qu-opin-b-2`
});

/** The labels of the opinion questions, matched by their bracketed tokens. */
export const OPINION_QUESTION_LABELS = Object.freeze({
  a1: /\[qu-opin-a-1\]/,
  a2: /\[qu-opin-a-2\]/,
  b1: /\[qu-opin-b-1\]/,
  b2: /\[qu-opin-b-2\]/
});

/** The choices of the multiple-choice opinion question, by id, with the labels they are shown with. */
export const POLICY_CHOICES = Object.freeze({
  'pol-a': 'Forests',
  'pol-b': 'Lakes',
  'pol-c': 'Cities'
});
