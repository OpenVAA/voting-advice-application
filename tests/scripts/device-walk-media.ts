/**
 * Serve the E2E video fixtures to a real device: copy them into the frontend's static folder under the names the `perm-question-video` dataset requests (`/e2e-placeholder/<name>`), or remove them again.
 *
 * Run from the repository root:
 *   yarn tsx tests/scripts/device-walk-media.ts           # copy
 *   yarn tsx tests/scripts/device-walk-media.ts --clean   # remove the folder
 *
 * The names are those of `servedVideoFiles`. q1 and q3 get the eight-second clip, as the VoiceOver walk serves q1, so there is time to walk a playing video by hand. `page-en.vtt` is the caption file of the page video that tests/tests/utils/deviceWalkStates.ts puts on the results. The target folder is gitignored.
 */

import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MEDIA_DIR, servedVideoFiles } from '../tests/fixtures/shared/video.fixture';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** The folder the frontend serves as `/e2e-placeholder/`, relative to the repository root. */
const TARGET_DIR = 'apps/frontend/static/e2e-placeholder';

function main(argv: ReadonlyArray<string>): void {
  const [argument, ...rest] = argv;
  if (rest.length > 0 || (argument !== undefined && argument !== '--clean')) {
    throw new Error(`unknown argument '${rest[0] ?? argument}'; expected none or --clean`);
  }
  const target = path.join(REPO_ROOT, TARGET_DIR);
  if (argument === '--clean') {
    rmSync(target, { recursive: true, force: true });
    process.stdout.write(`device-walk-media: removed ${TARGET_DIR}\n`);
    return;
  }
  const files = Object.entries({
    ...servedVideoFiles({ q1: 'main-16x9-8s', q3: 'main-16x9-8s' }),
    'page-en.vtt': 'eight-cues.vtt'
  });
  mkdirSync(target, { recursive: true });
  for (const [served, fixture] of files) copyFileSync(path.join(MEDIA_DIR, fixture), path.join(target, served));
  process.stdout.write(`device-walk-media: copied ${files.length} files into ${TARGET_DIR}\n`);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  process.stderr.write(`device-walk-media: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 2;
}
