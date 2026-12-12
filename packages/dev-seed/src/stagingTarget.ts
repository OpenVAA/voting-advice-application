/**
 * The staging gate for a hosted load run: the one hosted project the load tooling writes to is the staging project, named by the ref committed in the infrastructure and confirmed by the operator.
 *
 * `load-accounts` applies it to every hosted run, and `seed` to a hosted seed of a template in `STAGING_ONLY_TEMPLATES`.
 */

import { readFileSync } from 'node:fs';
import { readTfvarsString } from '../../../scripts/lib/tfvars.mjs';

/** The staging Supabase root's tfvars, relative to the repository root. */
export const STAGING_TFVARS_PATH = 'infra/envs/staging/supabase/terraform.tfvars';

/** A hosted Supabase project's API host: the project ref, then `.supabase.co`. */
const HOSTED_PROJECT_HOST = /^([a-z0-9]+)\.supabase\.co$/;

/** A Supabase project ref. */
const PROJECT_REF_SHAPE = /^[a-z0-9]{20}$/;

/**
 * Throw unless a non-local Supabase URL is the staging project and the operator confirmed it by its ref.
 *
 * The URL must be `https://<ref>.supabase.co`, its `<ref>` must equal `stagingRef`, the staging project's ref as committed in the infrastructure, and `confirmRef` must equal both. Any other hosted project, production included, is refused, whatever else the operator passes. The messages name the host and the refs only.
 *
 * @param url - the Supabase URL.
 * @param confirmRef - the `--confirm-ref` value, if given.
 * @param stagingRef - the staging project's ref.
 * @throws Error when any of the three disagree, or when the URL is not a hosted project's.
 */
export function assertStagingTarget(url: string, confirmRef: string | undefined, stagingRef: string): void {
  let parsed: URL | undefined;
  try {
    parsed = new URL(url);
  } catch {
    parsed = undefined;
  }
  const subdomain = parsed?.protocol === 'https:' ? HOSTED_PROJECT_HOST.exec(parsed.hostname)?.[1] : undefined;
  if (subdomain === undefined) {
    const host = parsed ? `'${parsed.host}'` : '(an unparseable URL)';
    throw new Error(
      `refusing non-local host ${host}: only a local stack or the staging project at https://<ref>.supabase.co is reached.`
    );
  }
  if (!PROJECT_REF_SHAPE.test(stagingRef)) {
    throw new Error(`the staging project ref could not be read (got '${stagingRef}'); refusing a hosted run.`);
  }
  if (subdomain !== stagingRef) {
    throw new Error(`host '${parsed!.host}' is not the staging project (${stagingRef}); refusing a hosted run.`);
  }
  if (confirmRef === undefined || confirmRef === '') {
    throw new Error(`a hosted run needs --confirm-ref ${stagingRef}, naming the staging project it reaches.`);
  }
  if (confirmRef !== stagingRef) {
    throw new Error(`--confirm-ref '${confirmRef}' does not name the staging project (${stagingRef}); refusing.`);
  }
}

/**
 * Read the staging Supabase root's tfvars from the repository.
 *
 * @returns the content of `infra/envs/staging/supabase/terraform.tfvars`.
 */
export function readStagingTfvars(): string {
  // src -> packages/dev-seed -> packages -> repository root
  return readFileSync(new URL(`../../../${STAGING_TFVARS_PATH}`, import.meta.url), 'utf8');
}

/**
 * Read `project_ref` out of the staging Supabase root's tfvars text, by the shared tfvars line reader.
 *
 * @param tfvars - the content of `infra/envs/staging/supabase/terraform.tfvars`.
 * @returns the ref.
 * @throws Error when the text names no `project_ref`, names it more than once, or holds a `project_ref` line the reader cannot read.
 */
export function parseStagingProjectRef(tfvars: string): string {
  const read = readTfvarsString(tfvars, 'project_ref');
  if (!read.ok) throw new Error(`the staging tfvars cannot be read: ${read.what}; refusing a hosted run.`);
  if (read.value === null) throw new Error('the staging tfvars name no project_ref; refusing a hosted run.');
  return read.value;
}
