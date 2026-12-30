import { describe, expect, it, vi } from 'vitest';
import { countVisit } from './count';

const PROJECT = '00000000-0000-0000-0000-0000000000a1';
const SECRET = 'server-secret-fixture-0123456789';
/** The credential the frontend server derives from {@link SECRET}. */
const CREDENTIAL = 'qB5dU-q2lMsWB7UhzdDuTozcgdqkUVLt7Zjy2Fof7_k';

function deps(over: Partial<Parameters<typeof countVisit>[0]> = {}) {
  return {
    presented: CREDENTIAL as string | null,
    secret: SECRET as string | undefined,
    readBody: vi.fn(async (): Promise<unknown> => ({ project_id: PROJECT })),
    count: vi.fn(async (): Promise<unknown> => true),
    log: vi.fn(),
    ...over
  };
}

describe('countVisit', () => {
  it.each([true, false])('answers what the database says of the project named: %s', async (admitted) => {
    const d = deps({ count: vi.fn(async () => admitted) });
    await expect(countVisit(d)).resolves.toEqual({ status: 200, body: { admitted } });
    expect(d.count).toHaveBeenCalledExactlyOnceWith(PROJECT);
    expect(d.log).not.toHaveBeenCalled();
  });

  it.each([null, '', 'another-secret', SECRET])(
    'refuses the credential %j before it reads the body',
    async (presented) => {
      const d = deps({ presented });
      await expect(countVisit(d)).resolves.toEqual({ status: 401, body: { status: 'unauthorized' } });
      expect(d.readBody).not.toHaveBeenCalled();
      expect(d.count).not.toHaveBeenCalled();
    }
  );

  it.each([null, [], {}, { project_id: 'A' }])('counts nothing for the body %j', async (body) => {
    const d = deps({ readBody: vi.fn(async () => body) });
    await expect(countVisit(d)).resolves.toEqual({ status: 400, body: { status: 'bad-request' } });
    expect(d.count).not.toHaveBeenCalled();
  });

  it('answers a body that is not JSON as one that names no project', async () => {
    const d = deps({ readBody: () => Promise.reject(new SyntaxError()) });
    await expect(countVisit(d)).resolves.toMatchObject({ status: 400 });
  });

  it('fails, and says so in the log, while the secret is unset', async () => {
    const d = deps({ secret: undefined });
    await expect(countVisit(d)).resolves.toEqual({ status: 500, body: { status: 'internal' } });
    expect(d.log).toHaveBeenCalledOnce();
    expect(d.count).not.toHaveBeenCalled();
  });

  it('fails with the project in the log when the database does', async () => {
    const d = deps({ count: () => Promise.reject({ code: '57014', message: 'canceled' }) });
    await expect(countVisit(d)).resolves.toMatchObject({ status: 500 });
    expect(d.log).toHaveBeenCalledExactlyOnceWith(
      expect.any(String),
      expect.objectContaining({ project: PROJECT, code: '57014' })
    );
  });
});
