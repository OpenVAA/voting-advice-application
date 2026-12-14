/**
 * perm-closed-project data-teardown project.
 *
 * Scoped to PREFIX='e2e-perm-closed-project-' (matches the template's own externalIdPrefix).
 *
 * It unregisters the auth user the setup minted for the seeded candidate, deletes the prefix, and always reopens the shared E2E project with `ensureProject`, which forces `open_for_voters = true`. `runTeardownAsserted` does not reopen the project, so this call is the one that does. Last, it empties the `customization` column and removes the project's branding objects, which the template's brand wrote.
 *
 * The five steps run independently: a failure in one does not skip the others, because leftover prefixed rows, a closed project and a brand left in the column would each fail later specs in the run. Once all five have run, the teardown fails with the one error that occurred, unchanged, or with an `AggregateError` whose message lists every failed step.
 */

import { test as teardown } from '@playwright/test';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';
import { runTeardownAsserted } from '../shared/assertTeardown';
import { runEveryStep } from '../shared/runEveryStep';

const PREFIX = 'e2e-perm-closed-project-';
// The auth.users row minted by the setup's forceRegister. runTeardown(PREFIX) deletes the seeded candidate row but NOT the auth user. Idempotent no-op when no matching auth.users row exists.
const CANDIDATE_EMAIL = `${PREFIX}cand-1@test.openvaa.local`;

teardown('delete perm-closed-project dataset and reopen the project', async () => {
  const client = new SupabaseAdminClient();
  await runEveryStep('perm-closed-project teardown', [
    ['unregister the seeded candidate auth user', () => client.unregisterUser(CANDIDATE_EMAIL)],
    ['delete the prefixed dataset', () => runTeardownAsserted(PREFIX, client)],
    ['reopen the project', () => client.ensureProject()],
    ['empty the customization column', () => client.replaceAppCustomization({})],
    ['remove the branding objects', async () => void (await client.removeBrandingObjects())]
  ]);
});
