/**
 * The committed Supabase types are generated from the migrations alone, never from a database that also holds the pgTAP and test-fixture helpers.
 *
 * `apps/supabase/supabase/tests/database/00-helpers.test.sql` and `tests/fixtures/invitation-link-witness.psql` create functions that persist in a local database once those tests have run. `yarn db:types` against such a database writes them into `packages/supabase-types/src/database.ts`, and CI's types-drift job, which regenerates from a fresh database, then fails. Regenerate after `yarn db:reset`.
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
/** `scripts/tests` → repo root. */
const REPO_ROOT = resolve(HERE, '../..');
const DATABASE_TYPES = resolve(REPO_ROOT, 'packages/supabase-types/src/database.ts');

/** A generated member key naming a test helper: `create_test_data`, `reset_role`, `invitation_link_witness*`, `set_test_*` or `test_*`. */
const TEST_HELPER_KEY = /^\s*(create_test_data|reset_role|invitation_link_witness\w*|set_test_\w+|test_\w+)\s*:/;

describe('generated Supabase types', () => {
  it('declare no pgTAP or test-fixture helper', () => {
    const helpers = readFileSync(DATABASE_TYPES, 'utf8')
      .split('\n')
      .map((line) => TEST_HELPER_KEY.exec(line)?.[1])
      .filter((name): name is string => name !== undefined);
    expect(helpers).toEqual([]);
  });

  it('recognise a helper key', () => {
    expect(TEST_HELPER_KEY.test('      test_user_id: { Args: { user_name: string }; Returns: string };')).toBe(true);
    expect(TEST_HELPER_KEY.test('      set_test_user: {')).toBe(true);
    expect(TEST_HELPER_KEY.test('      invitation_link_witness_open: {')).toBe(true);
    expect(TEST_HELPER_KEY.test('      claim_invitations: {')).toBe(false);
  });
});
