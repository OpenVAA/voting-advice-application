import { configureLogger } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { countVoterSession } from './voterSession';
import type { LogRecord } from '@openvaa/app-shared';

const PROJECT = '00000000-0000-0000-0000-0000000000a1';
const { callerMayOnProject, constants } = vi.hoisted(() => ({
  callerMayOnProject: vi.fn<() => Promise<boolean>>(),
  constants: { IDENTITY_CALLBACK_SERVER_SECRET: 'secret' }
}));
vi.mock('#lib/api/adminWriter.ts', () => ({ createAdminWriter: () => ({ callerMayOnProject }) }));
vi.mock('#lib/server/constants.ts', () => ({ constants }));

const invoke = vi.fn();

function count(user: unknown = null) {
  const locals = {
    safeGetSession: async () => ({ user, session: null }),
    supabase: { functions: { invoke } }
  } as unknown as App.Locals;
  return countVoterSession({ fetch, locals, projectId: PROJECT });
}

beforeEach(() => {
  constants.IDENTITY_CALLBACK_SERVER_SECRET = 'secret';
  invoke.mockReset().mockResolvedValue({ data: { admitted: true }, error: null });
  callerMayOnProject.mockReset().mockResolvedValue(false);
});

/** Run `call` with the logger capturing, and answer its result with the records it wrote. */
async function withCapturedLogs<TResult>(call: () => Promise<TResult>) {
  const records: Array<LogRecord> = [];
  configureLogger({ level: 'warn', sink: (record) => records.push(record) });
  try {
    return { result: await call(), records };
  } finally {
    configureLogger({ level: 'silent', sink: undefined });
  }
}

describe('countVoterSession', () => {
  it.each([true, false])('answers what the function says: %s', async (admitted) => {
    invoke.mockResolvedValue({ data: { admitted }, error: null });
    await expect(count()).resolves.toBe(admitted);
    expect(invoke).toHaveBeenCalledExactlyOnceWith(
      'voter-session',
      expect.objectContaining({
        headers: { 'x-identity-callback-secret': 'aCFZ06nJCdA2PKxrdsruwbCAiD0i4uvlbzY1GFqUEpU' },
        body: { project_id: PROJECT }
      })
    );
    expect(callerMayOnProject).not.toHaveBeenCalled();
  });

  it('does not count whoever works on the project', async () => {
    callerMayOnProject.mockResolvedValue(true);
    await expect(count({ id: 'u' })).resolves.toBe(true);
    expect(invoke).not.toHaveBeenCalled();
  });

  it('counts any other signed-in user', async () => {
    await count({ id: 'u' });
    expect(invoke).toHaveBeenCalledOnce();
  });

  it('lets the visit in when the function fails, and logs it', async () => {
    invoke.mockResolvedValue({ data: null, error: new Error('boom') });
    const { result, records } = await withCapturedLogs(() => count());
    expect(result).toBe(true);
    expect(records).toHaveLength(1);
  });

  it('counts nothing without the secret, and says so once', async () => {
    constants.IDENTITY_CALLBACK_SERVER_SECRET = '';
    const { records } = await withCapturedLogs(async () => {
      await expect(count()).resolves.toBe(true);
      await expect(count()).resolves.toBe(true);
    });
    expect(invoke).not.toHaveBeenCalled();
    expect(records).toHaveLength(1);
  });
});
