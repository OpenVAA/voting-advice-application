/**
 * Fixture INPUT for `node scripts/assert-project-id-reads.mjs`.
 *
 * Not compiled, not imported, not linted, not formatted (see .prettierignore). The guard scans it
 * on every invocation and compares the lines it flags with the sibling
 * `assert-project-id-reads.expected.ts.violations`, so its clean result over the real tree is only
 * ever reported in a run where the same scanner has been seen to flag something.
 *
 * This JSDoc names PUBLIC_PROJECT_ID in prose and must not be flagged.
 */

import { constants } from '$lib/utils/constants';
import { env } from '$env/dynamic/public';

// A line comment naming PUBLIC_PROJECT_ID: not flagged.
/* A block comment naming PUBLIC_PROJECT_ID: not flagged. */

export const fromConstants = constants.PUBLIC_PROJECT_ID;
export const fromEnv = env.PUBLIC_PROJECT_ID;
export const byName = process.env['PUBLIC_PROJECT_ID'];
export const message = `set ${'x'} PUBLIC_PROJECT_ID first`;

export const unrelated = constants.PUBLIC_SUPABASE_URL;
