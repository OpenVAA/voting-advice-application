/**
 * The `perm-question-video` dataset of the real-device walk of the video player, on a local stack, and its removal.
 *
 * Run from the repository root:
 *   yarn tsx tests/scripts/device-walk-seed.ts              # create the suite's project if missing, then seed
 *   yarn tsx tests/scripts/device-walk-seed.ts --teardown   # remove the dataset's rows
 *
 * It seeds exactly as the E2E project `data-setup-perm-question-video` does, without the candidate session: it
 * creates the suite's project when a fresh stack lacks it (`yarn db:seed` never creates a project), clears earlier
 * `test-` and `e2e-perm-` rows, and replaces the project's settings and customization with the dataset's own, so no
 * setting left by an earlier run reaches the walk. It works only in the suite's project (`E2E_PROJECT_ID` of the root
 * `.env`, the committed default when unset) and refuses a Supabase URL that is not local.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// The admin client reads the Supabase URL and key when its module loads, so the environment comes first.
process.loadEnvFile(path.join(REPO_ROOT, '.env'));

const { SupabaseAdminClient, resolveE2eProjectId } = await import('../tests/utils/supabaseAdminClient');
const { setupFromTemplate } = await import('../tests/setup/shared/setupFromTemplate');
const { runTeardown } = await import('@openvaa/dev-seed');
const { supabaseUrl } = await import('../tests/utils/supabaseUrl');

const TEMPLATE = 'perm-question-video';
const PREFIX = 'e2e-perm-qvid-';

/** Refuse a Supabase URL that is not on this machine. */
function assertLocalStack(): void {
  const host = new URL(supabaseUrl()).hostname;
  if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(host)) {
    throw new Error(`SUPABASE_URL points at ${host}; the walk's dataset is seeded on a local stack only`);
  }
}

async function main(argv: ReadonlyArray<string>): Promise<void> {
  const teardown = argv.includes('--teardown');
  const unknown = argv.filter((argument) => argument !== '--teardown');
  if (unknown.length > 0) throw new Error(`unknown argument '${unknown[0]}'; expected none or --teardown`);
  assertLocalStack();
  const project = resolveE2eProjectId();
  const client = new SupabaseAdminClient(undefined, undefined, project);
  if (teardown) {
    await runTeardown(PREFIX, client);
    process.stdout.write(`device-walk-seed: removed the ${PREFIX} rows from project ${project}\n`);
    return;
  }
  await client.ensureProject();
  await setupFromTemplate(TEMPLATE, { extraTeardownPrefix: ['test-', 'e2e-perm-'] });
  process.stdout.write(`device-walk-seed: seeded ${TEMPLATE} into project ${project}\n`);
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  process.stderr.write(`device-walk-seed: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 2;
}
