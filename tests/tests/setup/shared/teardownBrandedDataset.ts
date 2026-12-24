/**
 * Clearing the brand a dataset wrote, which would otherwise paint every later dataset's pages.
 */

import { runTeardownAsserted } from './assertTeardown';
import { runEveryStep } from './runEveryStep';
import { SupabaseAdminClient } from '../../utils/supabaseAdminClient';

/**
 * Tear down a dataset that writes a brand: empty the `customization` column, remove the project's branding objects and delete the dataset's rows.
 *
 * The three steps run independently, as {@link runEveryStep} runs them: a failure in one does not skip the others, and the teardown then fails with every error.
 *
 * @param name - The dataset's name, for the error message.
 * @param prefix - The prefix of the dataset's external ids.
 */
export async function teardownBrandedDataset(name: string, prefix: string): Promise<void> {
  const client = new SupabaseAdminClient();
  await runEveryStep(`${name} teardown`, [
    ...brandingSteps(client),
    ['delete the prefixed dataset', () => runTeardownAsserted(prefix, client)]
  ]);
}

/**
 * The steps that clear a project's brand, for {@link runEveryStep}: empty the `customization` column, then remove the branding objects.
 *
 * @param client - The client of the project.
 */
export function brandingSteps(client: SupabaseAdminClient): ReadonlyArray<readonly [string, () => Promise<void>]> {
  return [
    ['empty the customization column', () => client.replaceAppCustomization({})],
    ['remove the branding objects', async () => void (await client.removeBrandingObjects())]
  ];
}
