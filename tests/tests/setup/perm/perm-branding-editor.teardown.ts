/**
 * perm-branding-editor data-teardown project.
 *
 * Scoped to PREFIX='e2e-perm-brand-editor-'.
 *
 * It empties the `customization` column, removes the project's branding objects and deletes the prefix. The three steps run independently: a failure in one does not skip the others, because a brand the editor saved, left in the column or in storage, would paint every later dataset's pages. Once all three have run, the teardown fails with the one error that occurred, unchanged, or with an `AggregateError` whose message lists every failed step.
 */

import { test as teardown } from '@playwright/test';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { runTeardownAsserted } from '../shared/assertTeardown';
import { runEveryStep } from '../shared/runEveryStep';

const PREFIX = 'e2e-perm-brand-editor-';

teardown('delete perm-branding-editor dataset and its branding', async () => {
  const client = new SupabaseAdminClient();
  await runEveryStep('perm-branding-editor teardown', [
    ['empty the customization column', () => client.replaceAppCustomization({})],
    ['remove the branding objects', async () => void (await client.removeBrandingObjects())],
    ['delete the prefixed dataset', () => runTeardownAsserted(PREFIX, client)]
  ]);
});
