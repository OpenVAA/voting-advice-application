/**
 * The Commands by which an administrator answers a program's request and removes a program: the switch, the order of the stored choice and the answer to Auth, and what is left behind when one half fails.
 *
 * @vitest-environment node
 */
import { log } from '@openvaa/app-shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAccountAdminWriter } from '#lib/api/adminWriter.ts';
import { runTestCommand } from '#lib/testing/adminCommands.testUtils.ts';
import type { AdminCommandName } from './index';

const { env, oauth, rpc } = vi.hoisted(() => ({
  rpc: vi.fn(),
  env: {} as Record<string, string | undefined>,
  oauth: {
    getAuthorizationDetails: vi.fn(),
    approveAuthorization: vi.fn(),
    denyAuthorization: vi.fn(),
    revokeGrant: vi.fn()
  }
}));
vi.mock('#lib/server/privateEnv.ts', () => ({ env }));

const writer = createAccountAdminWriter({
  fetch,
  locals: { supabase: { auth: { oauth }, rpc } } as unknown as App.Locals
});

const FIRST = '11111111-1111-4111-8111-111111111111';
const SECOND = '22222222-2222-4222-8222-222222222222';
const ALLOW = { authorizationId: 'abc', projectIds: [FIRST], canChange: false };
const BACK = 'https://program.example.com/callback?code=1';

function run(name: AdminCommandName, payload: object) {
  return runTestCommand(name, payload, { writer });
}

function askedOf(redirect_uri: string) {
  return { data: { authorization_id: 'abc', redirect_uri, client: { id: 'c-1', name: 'Helper' } }, error: null };
}

/** An error Auth answers with, as its client reports it. */
function authError(status: number): Error {
  return Object.assign(new Error('refused'), { status });
}

function expectNothingAsked(): void {
  for (const call of [...Object.values(oauth), rpc]) expect(call).not.toHaveBeenCalled();
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
  vi.spyOn(log, 'warn').mockImplementation(() => undefined);
  env.CONNECTED_PROGRAMS = 'true';
  rpc.mockResolvedValue({ data: null, error: null });
  oauth.getAuthorizationDetails.mockResolvedValue(askedOf('https://program.example.com/callback'));
});

it.each([undefined, '', 'false', '1'])('are all off with the switch at %s', async (value) => {
  env.CONNECTED_PROGRAMS = value;
  for (const result of [
    await run('allowProgram', ALLOW),
    await run('denyProgram', { authorizationId: 'abc' }),
    await run('removeProgram', { id: 'c-1' })
  ])
    expect(result).toMatchObject({ status: 404, data: { type: 'off' } });
  expectNothingAsked();
});

describe('allowProgram', () => {
  it.each([false, true])('stores the chosen projects before it answers, with canChange %s', async (canChange) => {
    oauth.approveAuthorization.mockImplementation(async () => {
      expect(rpc.mock.calls).toEqual([
        ['allow_program', { p_client_id: 'c-1', p_project_ids: [FIRST, SECOND], p_can_change: canChange }]
      ]);
      return { data: { redirect_url: BACK }, error: null };
    });
    const payload = { authorizationId: 'abc', projectIds: [FIRST, SECOND], canChange };
    expect(await run('allowProgram', payload)).toMatchObject({ data: { type: 'answered', redirectUrl: BACK } });
    expect(oauth.approveAuthorization).toHaveBeenCalledWith('abc', { skipBrowserRedirect: true });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['no project', { projectIds: [] }],
    ['a request id that could change the path of the call', { authorizationId: '../../user' }]
  ])('refuses %s and asks Auth nothing', async (_, change) => {
    expect(await run('allowProgram', { ...ALLOW, ...change })).toMatchObject({ status: 400 });
    expectNothingAsked();
  });

  it('does not allow the program when the choice cannot be stored', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '42501' } });
    expect(await run('allowProgram', ALLOW)).toMatchObject({ status: 503, data: { type: 'failed' } });
    expect(oauth.approveAuthorization).not.toHaveBeenCalled();
  });

  it('leaves no stored choice behind when Auth does not take the answer', async () => {
    oauth.approveAuthorization.mockResolvedValue({ data: null, error: authError(500) });
    expect(await run('allowProgram', ALLOW)).toMatchObject({ status: 503 });
    expect(rpc).toHaveBeenLastCalledWith('remove_allowed_program', { p_client_id: 'c-1' });
  });

  it.each(['javascript:alert(1)', 'data:text/html,x', 'JavaScript:alert(1)'])(
    'never lets in a program whose answer would run as this site’s script: %s',
    async (address) => {
      oauth.getAuthorizationDetails.mockResolvedValue(askedOf(address));
      expect(await run('allowProgram', ALLOW)).toMatchObject({ status: 503 });
      expect(rpc).not.toHaveBeenCalled();
    }
  );
});

describe('denyProgram', () => {
  it('takes the refusal back to the program and stores nothing', async () => {
    oauth.denyAuthorization.mockResolvedValue({ data: { redirect_url: BACK }, error: null });
    const result = await run('denyProgram', { authorizationId: 'abc' });
    expect(result).toMatchObject({ data: { type: 'answered', redirectUrl: BACK } });
    expect(oauth.approveAuthorization).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('gives the page no address that is a script', async () => {
    oauth.denyAuthorization.mockResolvedValue({ data: { redirect_url: 'javascript:alert(1)' }, error: null });
    expect(await run('denyProgram', { authorizationId: 'abc' })).toMatchObject({ status: 503 });
  });
});

it.each([400, 404])('tells that the request is gone when Auth answers %i, and logs nothing', async (status) => {
  oauth.getAuthorizationDetails.mockResolvedValue({ data: null, error: authError(status) });
  oauth.denyAuthorization.mockResolvedValue({ data: null, error: authError(status) });
  expect(await run('allowProgram', ALLOW)).toMatchObject({ status: 410, data: { type: 'gone' } });
  expect(await run('denyProgram', { authorizationId: 'abc' })).toMatchObject({ status: 410, data: { type: 'gone' } });
  expect(log.error).not.toHaveBeenCalled();
});

describe('removeProgram', () => {
  it('ends the program’s access before its sessions', async () => {
    oauth.revokeGrant.mockImplementation(async () => {
      expect(rpc).toHaveBeenCalledWith('remove_allowed_program', { p_client_id: 'c-1' });
      return { data: {}, error: null };
    });
    expect(await run('removeProgram', { id: 'c-1' })).toMatchObject({ data: { type: 'removed' } });
    expect(oauth.revokeGrant).toHaveBeenCalledWith({ clientId: 'c-1' });
  });

  it('tells when either half of it fails', async () => {
    oauth.revokeGrant.mockResolvedValue({ data: null, error: authError(500) });
    expect(await run('removeProgram', { id: 'c-1' })).toMatchObject({ status: 500, data: { type: 'failed' } });
    oauth.revokeGrant.mockClear();
    rpc.mockResolvedValue({ data: null, error: { code: 'XX000' } });
    expect(await run('removeProgram', { id: 'c-1' })).toMatchObject({ status: 500 });
    expect(oauth.revokeGrant).not.toHaveBeenCalled();
  });
});
