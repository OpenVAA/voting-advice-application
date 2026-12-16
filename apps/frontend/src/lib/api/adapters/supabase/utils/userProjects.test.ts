/**
 * `readUserProjects` over a fake client: a well-formed answer is parsed, and an RPC error or a malformed answer is a failure.
 *
 * @vitest-environment node
 */

import { describe, expect, it, vi } from 'vitest';
import { readUserProjects } from './userProjects';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseDatabase } from '../supabaseAdapter.type';

const PROJECT = {
  project_id: '00000000-0000-0000-0000-00000000000a',
  account_id: '00000000-0000-0000-0000-0000000000ac',
  name: 'Alpha',
  status: 'active',
  default_locale: 'en',
  role: { scope: 'project', role: 'admin' },
  permissions: []
};

function fakeClient(answer: { data: unknown; error: unknown }) {
  const rpc = vi.fn(async () => answer);
  return { client: { rpc } as unknown as SupabaseClient<SupabaseDatabase>, rpc };
}

describe('readUserProjects', () => {
  it('asks get_user_projects with no argument and answers the parsed projects', async () => {
    const { client, rpc } = fakeClient({ data: [PROJECT], error: null });
    await expect(readUserProjects(client)).resolves.toEqual({ type: 'ok', projects: [PROJECT] });
    expect(rpc).toHaveBeenCalledWith('get_user_projects');
  });

  it('answers failure for an RPC error', async () => {
    const { client } = fakeClient({ data: null, error: { code: '42501', message: 'x' } });
    await expect(readUserProjects(client)).resolves.toEqual({ type: 'failure' });
  });

  it('answers failure for a malformed answer', async () => {
    const { client } = fakeClient({ data: [{ ...PROJECT, extra: 1 }], error: null });
    await expect(readUserProjects(client)).resolves.toEqual({ type: 'failure' });
    const { client: notAnArray } = fakeClient({ data: { project_id: 'x' }, error: null });
    await expect(readUserProjects(notAnArray)).resolves.toEqual({ type: 'failure' });
  });
});
