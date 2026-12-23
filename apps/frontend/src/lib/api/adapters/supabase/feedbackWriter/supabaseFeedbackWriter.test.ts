/**
 * @vitest-environment node
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROUTE } from '#lib/routes/index.ts';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { page } from '$app/state';
import { SupabaseFeedbackWriter } from './supabaseFeedbackWriter';
import type { Database } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';

const { env } = vi.hoisted(() => ({ env: { browser: false } }));

vi.mock('$app/env', () => ({
  get browser() {
    return env.browser;
  }
}));

/** Records every table the writer reaches for and every payload it hands over, so the test can assert that exactly one call is made and what it carries. */
function createRecordingClient(insertError: { message: string } | null = null): {
  client: SupabaseClient<Database>;
  calls: Array<{ table: string; method: string; payload?: unknown }>;
} {
  const calls: Array<{ table: string; method: string; payload?: unknown }> = [];

  const client = {
    from: vi.fn((table: string) => ({
      select: vi.fn((columns?: string) => {
        calls.push({ table, method: 'select', payload: columns });
        const chain = {
          limit: vi.fn(() => chain),
          eq: vi.fn(() => chain),
          single: vi.fn(() => Promise.resolve({ data: null, error: { message: 'no app_settings row' } }))
        };
        return chain;
      }),
      insert: vi.fn((payload: unknown) => {
        calls.push({ table, method: 'insert', payload });
        return Promise.resolve({ data: null, error: insertError });
      })
    }))
  } as unknown as SupabaseClient<Database>;

  return { client, calls };
}

function build(
  insertError: { message: string } | null = null,
  projectId: string = TEST_PROJECT_ID
): {
  writer: SupabaseFeedbackWriter;
  calls: Array<{ table: string; method: string; payload?: unknown }>;
} {
  const { client, calls } = createRecordingClient(insertError);
  const writer = new SupabaseFeedbackWriter({
    fetch: (() => Promise.resolve(new Response())) as Fetch,
    client,
    projectId
  });
  return { writer, calls };
}

describe('SupabaseFeedbackWriter', () => {
  it('issues exactly one Supabase call, the insert', async () => {
    const { writer, calls } = build();
    await writer.postFeedback({ rating: 4, description: 'fine' });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ table: 'feedback', method: 'insert' });
  });

  it('never reads app_settings to discover the project id', async () => {
    const { writer, calls } = build();
    await writer.postFeedback({ rating: 4 });
    expect(calls.some((call) => call.table === 'app_settings')).toBe(false);
  });

  it('inserts the project the adapter was built for', async () => {
    const { writer, calls } = build(null, '00000000-0000-0000-0000-0000000000e2');
    await writer.postFeedback({ rating: 2, description: 'meh' });
    expect(calls[0].payload).toMatchObject({
      project_id: '00000000-0000-0000-0000-0000000000e2',
      rating: 2,
      description: 'meh'
    });
  });

  it('keeps the postFeedback error convention', async () => {
    const { writer } = build({ message: 'rate limited' });
    await expect(writer.postFeedback({ rating: 1 })).rejects.toThrow('postFeedback: rate limited');
  });

  it('returns a success result when the insert succeeds', async () => {
    const { writer } = build();
    await expect(writer.postFeedback({ description: 'ok' })).resolves.toEqual({ type: 'success' });
  });

  describe('in the browser', () => {
    afterEach(() => {
      env.browser = false;
      page.route.id = null;
      vi.unstubAllGlobals();
    });

    /** Stand in for the browser: a page address carrying a token, as a mailed link's would. */
    function enterBrowser(routeId: typeof page.route.id): void {
      env.browser = true;
      page.route.id = routeId;
      vi.stubGlobal('window', { location: { href: 'https://vaa.example.org/results?token_hash=secret&code=abc' } });
    }

    it('stores the route id of the page, not its address', async () => {
      enterBrowser(ROUTE.Questions);
      const { writer, calls } = build();
      await writer.postFeedback({ rating: 3 });
      const payload = calls[0].payload as { url: string | null };
      expect(payload.url).toBe(ROUTE.Questions);
      expect(JSON.stringify(payload)).not.toContain('token_hash');
    });

    it('stores no address for a route that is not a page', async () => {
      enterBrowser('/api/auth/logout');
      const { writer, calls } = build();
      await writer.postFeedback({ rating: 3 });
      expect((calls[0].payload as { url: string | null }).url).toBeNull();
    });

    it('cuts a long user agent to 512 characters', async () => {
      enterBrowser(ROUTE.Questions);
      vi.stubGlobal('navigator', { userAgent: 'a'.repeat(600) });
      const { writer, calls } = build();
      await writer.postFeedback({ rating: 3 });
      expect((calls[0].payload as { user_agent: string | null }).user_agent).toBe('a'.repeat(512));
    });
  });
});
