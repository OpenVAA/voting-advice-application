/**
 * `readProjectForHost` over a fake client: a canonical uuid answer is returned normalised, anything else is `null`, and an RPC error throws.
 *
 * @vitest-environment node
 */

import { describe, expect, it, vi } from 'vitest';
import { readProjectForHost } from './projectForHost';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { SupabaseDatabase } from '../supabaseAdapter.type';

/**
 * A client whose `rpc` answers `answer`, recording its calls.
 * @param answer - What the call settles to.
 */
function fakeClient(answer: { data: unknown; error: unknown }) {
  const abortSignal = vi.fn();
  const call = Object.assign(Promise.resolve(answer), {
    abortSignal: (signal: AbortSignal) => {
      abortSignal(signal);
      return Promise.resolve(answer);
    }
  });
  const rpc = vi.fn(() => call);
  return { client: { rpc } as unknown as SupabaseClient<SupabaseDatabase>, rpc, abortSignal };
}

describe('readProjectForHost', () => {
  it('answers a canonical uuid normalised to lower case', async () => {
    const { client, rpc } = fakeClient({ data: '00000000-0000-0000-0000-00000000000A', error: null });
    expect(await readProjectForHost(client, 'A.Example.ORG:443')).toBe('00000000-0000-0000-0000-00000000000a');
    expect(rpc).toHaveBeenCalledWith('project_for_host', { p_host: 'A.Example.ORG:443' });
  });

  it.each([
    ['null', null],
    ['an empty string', ''],
    ['a string that is not a uuid', 'not-a-uuid'],
    ['a number', 42]
  ])('answers null for %s', async (_label, data) => {
    const { client } = fakeClient({ data, error: null });
    expect(await readProjectForHost(client, 'a.test')).toBeNull();
  });

  it('rejects on an RPC error, naming the function and the code and not the host', async () => {
    const { client } = fakeClient({ data: null, error: { code: '42501', message: 'denied' } });
    const failure = readProjectForHost(client, 'secret-host.test');
    await expect(failure).rejects.toThrow(/project_for_host.*42501/);
    await expect(failure).rejects.not.toThrow(/secret-host/);
  });

  it('passes the signal to the call when one is given', async () => {
    const { client, abortSignal } = fakeClient({ data: null, error: null });
    const signal = new AbortController().signal;
    await readProjectForHost(client, 'a.test', signal);
    expect(abortSignal).toHaveBeenCalledWith(signal);
  });
});
