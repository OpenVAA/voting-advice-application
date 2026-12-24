import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { readDedicatedTarget } from './deployedTarget';
import type { DedicatedTarget } from './deployedTarget';

/**
 * What the unit tests of the deployed-target gate and of the per-host gate share: the committed staging identity, two commit ids and the page SvelteKit serves.
 */

/** The repository root. */
export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** The tfvars of the default deployment, staging, relative to the repository root. */
export const STAGING_TFVARS = 'infra/envs/staging/supabase/terraform.tfvars';
/** The identity the staging tfvars commits. */
export const DEDICATED: DedicatedTarget = readDedicatedTarget(
  fs.readFileSync(path.join(REPO_ROOT, STAGING_TFVARS), 'utf8'),
  STAGING_TFVARS
);
/** The API origin of that project. */
export const DEDICATED_URL = `https://${DEDICATED.projectRef}.supabase.co`;
/** The commit a passing target serves. */
export const SHA = '712947a1bd44a735f66ee8f51610f4748d76cd30';
/** A commit it does not serve. */
export const OTHER_SHA = 'ffffffffffffffffffffffffffffffffffffffff';

/**
 * Writes a flat environment the way SvelteKit 3 inlines it, through devalue's `uneval`: identifier keys bare, strings double-quoted with `<` escaped, `undefined` as `void 0`.
 *
 * @param env - The environment to write.
 * @returns The object literal.
 */
export function kitEnvLiteral(env: Record<string, unknown>): string {
  const entries = Object.entries(env).map(([key, value]) => {
    const literal =
      typeof value === 'string'
        ? JSON.stringify(value).replaceAll('<', '\\u003C')
        : value === undefined
          ? 'void 0'
          : String(value);
    return `${/^[_$a-zA-Z][_$a-zA-Z0-9]*$/.test(key) ? key : JSON.stringify(key)}:${literal}`;
  });
  return `{${entries.join(',')}}`;
}

/**
 * Writes the document SvelteKit renders, with the env line written the way its renderer writes it.
 *
 * @param options - `projectId`, the page's project id, or `null` for a page without one; `supabaseUrl`, its `PUBLIC_SUPABASE_URL`; `envLine`, a whole env line to serve instead.
 * @returns The document.
 */
export function servedPage({
  projectId = DEDICATED.publicProjectId,
  supabaseUrl = DEDICATED_URL,
  envLine
}: {
  projectId?: string | null;
  supabaseUrl?: unknown;
  envLine?: string;
} = {}): string {
  const env = {
    PUBLIC_DEBUG: undefined,
    PUBLIC_PROJECT_ID: projectId ?? undefined,
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'not-a-key',
    PUBLIC_SUPABASE_URL: supabaseUrl
  };
  const line = envLine ?? `\t\t\t\t\t\tenv: ${kitEnvLiteral(env)}`;
  const attribute = projectId === null ? '' : ` data-project-id="${projectId}"`;
  return [
    '<!doctype html>',
    '<html lang="en">',
    `<body${attribute}>`,
    '\t\t<script>',
    '\t\t\t{',
    '\t\t\t\t__sveltekit_x8y83y = {',
    '\t\t\t\t\t\tbase: new URL(".", location).pathname.slice(0, -1),',
    line,
    '\t\t\t\t\t};',
    '\t\t\t}',
    '\t\t</script>',
    '</body>',
    '</html>'
  ].join('\n');
}
