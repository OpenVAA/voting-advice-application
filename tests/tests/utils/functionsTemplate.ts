/**
 * The values of the Edge Functions' tracked settings template, from which `tests/scripts/e2e-run.sh` copies the sending address and the default contact into the file it serves the functions with.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fromTemplate } from './edgeEnvFile';
import { TESTS_DIR } from './testsDir';

/** The template, `apps/supabase/supabase/functions/.env.example`. */
const FUNCTIONS_TEMPLATE_PATH = path.resolve(TESTS_DIR, '../../apps/supabase/supabase/functions/.env.example');

/**
 * The value the template sets for a name.
 *
 * @param name - The variable's name.
 * @throws Error when the template sets no value for the name.
 */
export function functionsTemplateValue(name: string): string {
  const lines = fs.readFileSync(FUNCTIONS_TEMPLATE_PATH, 'utf8').split('\n');
  return fromTemplate(lines, name).slice(name.length + 1);
}
