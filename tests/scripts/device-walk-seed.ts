/**
 * The states of the device walk, on a local stack, and their removal.
 *
 * Run from the repository root:
 *   yarn tsx tests/scripts/device-walk-seed.ts <state>      # seed the state and print the path to open
 *   yarn tsx tests/scripts/device-walk-seed.ts              # the same as the state `video`
 *   yarn tsx tests/scripts/device-walk-seed.ts --teardown   # remove the rows and the branding of the state that is seeded
 *
 * The states are those of tests/tests/utils/deviceWalkStates.ts; an unknown name lists them.
 *
 * It seeds as the E2E project `data-setup-<template>` does, without a candidate session: it creates the suite's project when a fresh stack lacks it (`yarn db:seed` never creates a project), clears earlier `test-` and `e2e-perm-` rows, and replaces the project's settings and customization, so nothing of an earlier state or run reaches the walk. Then it writes the state's own settings, customization and question changes. It works only in the suite's project (`E2E_PROJECT_ID` of the root `.env`, the committed default when unset) and refuses a Supabase URL that is not local.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// The admin client reads the Supabase URL and key when its module loads, so the environment comes first.
process.loadEnvFile(path.join(REPO_ROOT, '.env'));

const { SupabaseAdminClient, resolveE2eProjectId } = await import('../tests/utils/supabaseAdminClient');
const { setupFromTemplate } = await import('../tests/setup/shared/setupFromTemplate');
const { BUILT_IN_TEMPLATES, runTeardown } = await import('@openvaa/dev-seed');
const { deviceWalkState } = await import('../tests/utils/deviceWalkStates');
const { supabaseUrl } = await import('../tests/utils/supabaseUrl');

/** The state a call without arguments seeds. */
const DEFAULT_STATE = 'video';
/** The prefix every state's template begins its external ids with. */
const STATES_PREFIX = 'e2e-perm-';

/** Refuse a Supabase URL that is not on this machine. */
function assertLocalStack(): void {
  const host = new URL(supabaseUrl()).hostname;
  if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) {
    throw new Error(`SUPABASE_URL points at ${host}; the walk's dataset is seeded on a local stack only`);
  }
}

/** Seed the state `name` and return the path to open. */
async function seedState(name: string, client: InstanceType<typeof SupabaseAdminClient>): Promise<string> {
  const { template, settings, customization, questions = {}, path: openPath } = deviceWalkState(name);
  await client.ensureProject();
  // Cleared here and not by `setupFromTemplate`, which would first warn about the rows it finds.
  for (const prefix of ['test-', STATES_PREFIX]) await runTeardown(prefix, client);
  await setupFromTemplate(template, settings ? { appSettingsOverride: settings } : {});
  if (customization) await client.replaceAppCustomization(customization(await client.getAppCustomization()));
  for (const [externalId, { name: questionName, customData, choices }] of Object.entries(questions)) {
    const fullId = `${BUILT_IN_TEMPLATES[template].externalIdPrefix}${externalId}`;
    const found = await client.findData('questions', { external_id: { $eq: fullId } });
    const row = found.data?.[0];
    if (!row) throw new Error(`the question ${fullId} was not found: ${found.cause ?? 'no such row'}`);
    await client.update('questions', row.id as string, {
      ...(questionName ? { name: questionName } : {}),
      ...(customData ? { custom_data: { ...(row.custom_data as object | null), ...customData } } : {}),
      ...(choices ? { choices } : {})
    });
  }
  return openPath;
}

async function main(argv: ReadonlyArray<string>): Promise<void> {
  const [argument = DEFAULT_STATE, ...rest] = argv;
  if (rest.length > 0) throw new Error(`unknown argument '${rest[0]}'; expected one state name or --teardown`);
  const teardown = argument === '--teardown';
  if (!teardown) deviceWalkState(argument);
  assertLocalStack();
  const project = resolveE2eProjectId();
  const client = new SupabaseAdminClient(undefined, undefined, project);
  if (teardown) {
    await runTeardown(STATES_PREFIX, client);
    await client.removeBrandingObjects();
    await client.replaceAppCustomization({});
    process.stdout.write(
      `device-walk-seed: removed the ${STATES_PREFIX} rows and the branding from project ${project}\n`
    );
    return;
  }
  const openPath = await seedState(argument, client);
  process.stdout.write(`device-walk-seed: seeded ${argument} into project ${project}\nOpen: ${openPath}\n`);
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  process.stderr.write(`device-walk-seed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 2;
}
