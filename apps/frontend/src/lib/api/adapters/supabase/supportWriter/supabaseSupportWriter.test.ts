import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TEST_PROJECT_ID } from '#lib/testing/testProject.ts';
import { SupabaseSupportWriter } from './supabaseSupportWriter';
import type { SupportTicketContext } from '@openvaa/app-shared';
import type { Database } from '@openvaa/supabase-types';
import type { SupabaseClient } from '@supabase/supabase-js';

const env = vi.hoisted(() => ({ browser: false }));
vi.mock('$app/env', () => env);

/** What one stubbed call answers: a reply, a throw, or nothing until it is aborted. */
type Answer = { data?: unknown; error?: { code?: string; message: string } | null } | 'throw' | 'hang';

/** A client whose `rpc` records each call and answers the next of the given answers. */
function createClient(answers: Array<Answer>): {
  client: SupabaseClient<Database>;
  calls: Array<{ fn: string; args: Record<string, unknown>; signal?: AbortSignal }>;
} {
  const calls: Array<{ fn: string; args: Record<string, unknown>; signal?: AbortSignal }> = [];
  const client = {
    rpc: vi.fn((fn: string, args: Record<string, unknown>) => {
      const call: { fn: string; args: Record<string, unknown>; signal?: AbortSignal } = { fn, args };
      calls.push(call);
      const answer = answers.shift() ?? { data: null, error: { code: 'XX000', message: 'no answer left' } };
      return {
        abortSignal(signal: AbortSignal) {
          call.signal = signal;
          if (answer === 'throw') return Promise.reject(new TypeError('Failed to fetch'));
          if (answer === 'hang')
            return new Promise((resolve) => {
              signal.addEventListener('abort', () =>
                resolve({ data: null, error: { code: '20', message: 'AbortError: The operation was aborted' } })
              );
            });
          return Promise.resolve({ data: answer.data ?? null, error: answer.error ?? null });
        }
      };
    })
  } as unknown as SupabaseClient<Database>;
  return { client, calls };
}

function build(answers: Array<Answer>, projectId: string = TEST_PROJECT_ID) {
  const { client, calls } = createClient(answers);
  const writer = new SupabaseSupportWriter({
    fetch: (() => Promise.resolve(new Response())) as Fetch,
    client,
    projectId
  });
  return { writer, calls };
}

const MESSAGE = 'My secret problem text';
const REPLY = 'reporter-private@example.org';
const CONTEXT: SupportTicketContext = { app: 'voter', route_id: '/results', locale: 'en' };
const CLIENT_ERRORS: SupportTicketContext['client_errors'] = [
  { kind: 'error', routeId: '/', build: 'b1', error: { type: 'TypeError', frames: [] } }
];

function input(overrides: Partial<Parameters<SupabaseSupportWriter['fileTicket']>[0]> = {}) {
  return {
    clientToken: '11111111-2222-4333-8444-555555555555',
    category: 'sign-in' as const,
    message: MESSAGE,
    replyEmail: REPLY,
    context: CONTEXT,
    trap: '',
    fillMs: 5123.6,
    timeoutMs: 8000,
    ...overrides
  };
}

const FILED: Answer = { data: { reference: 'AB12CD34' } };

describe('SupabaseSupportWriter.fileTicket', () => {
  beforeEach(() => {
    env.browser = false;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('calls file_support_ticket once with the adapter project and every argument', async () => {
    const { writer, calls } = build([FILED], '00000000-0000-0000-0000-0000000000e2');
    await writer.fileTicket(input({ entity: { type: 'candidate', id: 'c1' } }));
    expect(calls).toHaveLength(1);
    expect(calls[0].fn).toBe('file_support_ticket');
    expect(calls[0].args).toEqual({
      p_project_id: '00000000-0000-0000-0000-0000000000e2',
      p_client_token: '11111111-2222-4333-8444-555555555555',
      p_category: 'sign-in',
      p_message: MESSAGE,
      p_reply_email: REPLY,
      p_entity_type: 'candidate',
      p_entity_id: 'c1',
      p_user_agent: null,
      p_context: CONTEXT,
      p_trap: '',
      p_fill_ms: 5124
    });
    expect(calls[0].signal).toBeInstanceOf(AbortSignal);
  });

  it('sends NULL for an absent reply address and entity', async () => {
    const { writer, calls } = build([FILED]);
    await writer.fileTicket(input({ replyEmail: undefined }));
    expect(calls[0].args).toMatchObject({ p_reply_email: null, p_entity_type: null, p_entity_id: null });
  });

  it('caps the fill time at the largest database integer', async () => {
    const { writer, calls } = build([FILED]);
    await writer.fileTicket(input({ fillMs: 30 * 24 * 60 * 60 * 1000 }));
    expect(calls[0].args.p_fill_ms).toBe(2_147_483_647);
  });

  it('answers filed with the reference', async () => {
    const { writer } = build([FILED]);
    await expect(writer.fileTicket(input())).resolves.toEqual({ type: 'filed', reference: 'AB12CD34' });
  });

  it.each([
    ['OV107', 'throttled'],
    ['OV105', 'archived'],
    ['22023', 'invalid'],
    ['XX000', 'failure'],
    ['42501', 'failure']
  ])('answers a %s refusal as %s', async (code, type) => {
    const { writer } = build([{ error: { code, message: 'refused' } }]);
    await expect(writer.fileTicket(input())).resolves.toEqual({ type });
  });

  it('answers a reply out of shape as a failure', async () => {
    const { writer } = build([{ data: { ref: 'x' } }]);
    await expect(writer.fileTicket(input())).resolves.toEqual({ type: 'failure' });
  });

  it('answers a thrown fetch as a failure', async () => {
    const { writer } = build(['throw']);
    await expect(writer.fileTicket(input())).resolves.toEqual({ type: 'failure' });
  });

  it('aborts a call that outlives the deadline and answers timeout', async () => {
    const deadline = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal);
    const { writer, calls } = build(['hang']);
    const outcome = writer.fileTicket(input({ timeoutMs: 8000 }));
    expect(timeout).toHaveBeenCalledExactlyOnceWith(8000);
    expect(calls[0].signal).toBe(deadline.signal);
    deadline.abort();
    await expect(outcome).resolves.toEqual({ type: 'timeout' });
  });

  it('retries a 22023 once without client_errors, with the same client token, and answers the retry', async () => {
    const { writer, calls } = build([{ error: { code: '22023', message: 'too big' } }, FILED]);
    const outcome = await writer.fileTicket(input({ context: { ...CONTEXT, client_errors: CLIENT_ERRORS } }));
    expect(outcome).toEqual({ type: 'filed', reference: 'AB12CD34' });
    expect(calls).toHaveLength(2);
    expect(calls[0].args.p_context).toEqual({ ...CONTEXT, client_errors: CLIENT_ERRORS });
    expect(calls[1].args.p_context).toEqual(CONTEXT);
    expect(calls[1].args.p_client_token).toBe(calls[0].args.p_client_token);
  });

  it('answers the retry own outcome when it too is refused', async () => {
    const { writer, calls } = build([
      { error: { code: '22023', message: 'too big' } },
      { error: { code: 'OV107', message: 'later' } }
    ]);
    const outcome = await writer.fileTicket(input({ context: { ...CONTEXT, client_errors: CLIENT_ERRORS } }));
    expect(outcome).toEqual({ type: 'throttled' });
    expect(calls).toHaveLength(2);
  });

  it('answers a 22023 without client_errors as invalid after one call', async () => {
    const { writer, calls } = build([{ error: { code: '22023', message: 'bad' } }, FILED]);
    await expect(writer.fileTicket(input())).resolves.toEqual({ type: 'invalid' });
    expect(calls).toHaveLength(1);
  });

  it('reads the user agent in the browser and cuts it to 512 characters', async () => {
    env.browser = true;
    vi.stubGlobal('navigator', { userAgent: `${'ä'.repeat(600)}` });
    const { writer, calls } = build([FILED]);
    await writer.fileTicket(input());
    expect(calls[0].args.p_user_agent).toBe('ä'.repeat(512));
  });

  it('logs neither the message nor the reply address on any outcome', async () => {
    const recorded: Array<unknown> = [];
    function record(...args: Array<unknown>): void {
      recorded.push(args);
    }
    for (const level of ['debug', 'info', 'warn', 'error'] as const) vi.spyOn(log, level).mockImplementation(record);
    for (const level of ['debug', 'info', 'log', 'warn', 'error'] as const)
      vi.spyOn(console, level).mockImplementation(record);
    const answers: Array<Answer> = [
      FILED,
      { error: { code: 'OV107', message: MESSAGE } },
      { error: { code: 'OV105', message: REPLY } },
      { error: { code: '22023', message: MESSAGE } },
      { error: { code: 'XX000', message: REPLY } },
      { data: { ref: MESSAGE } },
      'throw'
    ];
    const { writer } = build(answers);
    for (let i = 0; i < 7; i++) await writer.fileTicket(input());
    expect(recorded.length).toBeGreaterThan(0);
    const text = JSON.stringify(recorded);
    expect(text).not.toContain(MESSAGE);
    expect(text).not.toContain(REPLY);
  });
});
