/**
 * The Commands on the session and the account, from the methods the screens call to what each reaches: the writer, the entry flow, and the form actions that sign in.
 */
import { log } from '@openvaa/app-shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TooManyRequestsError } from '#lib/api/base/tooManyRequestsError.ts';
import { createCommandCallers } from '#lib/commands/index.ts';
import { accountTransport } from './accountHandlers';
import { accountMethods } from './accountMethods';
import type { ContestantAccountCommands } from '#lib/commands/contestant/account.ts';
import type { ContestantSession } from './accountHandlers';

const { applyAction, takeBotCheckToken } = vi.hoisted(() => ({ applyAction: vi.fn(), takeBotCheckToken: vi.fn() }));

vi.mock('$app/forms', () => ({
  applyAction,
  deserialize: (text: string) => JSON.parse(text) as unknown
}));
vi.mock('#lib/botCheck/index.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  takeBotCheckToken
}));

const CREDENTIALS = { email: 'someone@example.test', password: ' a pass phrase ' };
const CODE = 'A-CODE';
const REDIRECT = { type: 'redirect', status: 303, location: '/contestant' };

const order = new Array<string>();
const post = vi.fn();

const auth = {
  setPassword: vi.fn(),
  deleteAccount: vi.fn(),
  enrollSecondFactor: vi.fn(),
  verifySecondFactor: vi.fn()
};
const entryFlow = { holdCode: vi.fn(), send: vi.fn(), resend: vi.fn(), clear: vi.fn(() => void order.push('clear')) };
const writer = { checkInvitationCode: vi.fn(), registerIdentityProviderAccount: vi.fn() };
const logout = vi.fn();

const commands = createCommandCallers<ContestantAccountCommands>(
  accountTransport(
    () => ({ auth, entryFlow, writer: () => writer, addressOf: (route) => `/${route}`, logout }) as ContestantSession
  )
);
const methods = accountMethods(commands);

/** Has the sign-in's action answer. */
function answerPost(result: object): void {
  post.mockResolvedValue(new Response(JSON.stringify(result)));
}

/** The address and the fields of the last post. */
function posted(): { address: string; fields: Record<string, string> } {
  const [address, { body }] = post.mock.calls[0] as [string, { body: URLSearchParams }];
  return { address, fields: Object.fromEntries(body) };
}

beforeEach(() => {
  vi.stubGlobal('fetch', post);
  applyAction.mockImplementation(async () => void order.push('follow'));
  vi.spyOn(log, 'error').mockImplementation(() => undefined);
});

afterEach(() => {
  order.length = 0;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  for (const mock of [post, applyAction, takeBotCheckToken, logout, ...Object.values(auth), ...Object.values(writer)])
    mock.mockReset();
  for (const mock of [entryFlow.holdCode, entryFlow.send, entryFlow.resend]) mock.mockReset();
  entryFlow.clear.mockClear();
});

describe('signing in', () => {
  it('posts to the page with the form, with a token of the bot check, and clears the entry flow once the redirect was followed', async () => {
    takeBotCheckToken.mockResolvedValue('token');
    answerPost(REDIRECT);
    await expect(methods.signIn({ ...CREDENTIALS, redirectTo: 'contestant/help' })).resolves.toEqual({});
    expect(posted()).toEqual({
      address: '/ContestantAppLoginEmail',
      fields: { ...CREDENTIALS, redirectTo: 'contestant/help', botCheckToken: 'token' }
    });
    expect(post.mock.calls[0][1].headers).toMatchObject({ 'x-sveltekit-action': 'true' });
    expect(applyAction).toHaveBeenCalledWith(REDIRECT);
    expect(order).toEqual(['follow', 'clear']);
  });

  it('with a code posts to its own page, and asks for no token', async () => {
    answerPost(REDIRECT);
    await methods.signInWithCode({ code: CODE, password: CREDENTIALS.password });
    expect(posted()).toEqual({
      address: '/ContestantAppRegisterCodeSignIn',
      fields: { code: CODE, password: CREDENTIALS.password }
    });
    expect(takeBotCheckToken).not.toHaveBeenCalled();
  });

  it('answers the status of a refusal, and neither moves nor clears', async () => {
    answerPost({ type: 'failure', status: 403, data: { status: 403 } });
    await expect(methods.signIn(CREDENTIALS)).resolves.toEqual({ refused: 403 });
    expect(await commands.signIn(CREDENTIALS)).toEqual({ type: 'error', status: 500, error: expect.anything() });
    expect(order).toEqual([]);
  });

  it('answers 500 when the post got no answer', async () => {
    post.mockRejectedValue(new Error('offline'));
    await expect(methods.signIn(CREDENTIALS)).resolves.toEqual({ refused: 500 });
    expect(order).toEqual([]);
  });
});

describe('a registration code', () => {
  it.each(['valid', 'used'] as const)('that is %s is held for the next screen', async (status) => {
    writer.checkInvitationCode.mockResolvedValue(status);
    await expect(methods.checkInvitationCode({ code: CODE })).resolves.toBe(status);
    expect(entryFlow.holdCode.mock.calls).toEqual([[{ code: CODE, status }]]);
  });

  it('checked over the limit is refused with the wait, which the method throws', async () => {
    writer.checkInvitationCode.mockRejectedValue(new TooManyRequestsError(61));
    expect(await commands.checkCode({ code: CODE })).toMatchObject({
      type: 'failure',
      status: 429,
      data: { type: 'throttled', retryAfterSeconds: 61 }
    });
    await expect(methods.checkInvitationCode({ code: CODE })).rejects.toMatchObject({ retryAfterSeconds: 61 });
    expect(entryFlow.holdCode).not.toHaveBeenCalled();
  });
});

describe('a mailed link', () => {
  it.each([{ reason: 'throttled', retryAfterSeconds: 5 }, { reason: 'botCheck' }, undefined])(
    'answers the screen as the entry flow did: %o',
    async (refusal) => {
      entryFlow.send.mockResolvedValue(refusal);
      entryFlow.resend.mockResolvedValue(refusal);
      const request = { origin: 'forgotPassword', email: CREDENTIALS.email } as const;
      await expect(methods.sendEntryLink(request)).resolves.toEqual(refusal);
      await expect(methods.resendEntryLink()).resolves.toEqual(refusal);
      expect(entryFlow.send).toHaveBeenCalledWith(request);
    }
  );
});

describe('the account', () => {
  it.each([
    { type: 'success' },
    { type: 'refused', reason: 'current-password-wrong' },
    { type: 'refused', reason: 'current-password-required' },
    { type: 'failure' }
  ])('answers a new password as the writer did: %o', async (answer) => {
    auth.setPassword.mockResolvedValue(answer);
    await expect(methods.setPassword({ password: 'new', currentPassword: undefined })).resolves.toEqual(answer);
  });

  it.each([{ type: 'success' }, { type: 'failure', reason: 'wrong' }, { type: 'failure', reason: 'throttled' }])(
    'answers a code of the second factor as the writer did: %o',
    async (answer) => {
      auth.verifySecondFactor.mockResolvedValue(answer);
      await expect(methods.verifySecondFactor({ code: '123456' })).resolves.toEqual(answer);
    }
  );

  it.each(['success', 'failure'])('answers a deletion as the writer did: %s', async (type) => {
    auth.deleteAccount.mockResolvedValue({ type });
    await expect(methods.deleteAccount()).resolves.toEqual({ type });
  });

  it('answers the outcome of saved details, or nothing when there was none', async () => {
    writer.registerIdentityProviderAccount.mockResolvedValueOnce('in-use').mockResolvedValueOnce(undefined);
    await expect(methods.registerIdentityProviderAccount({ intent: 'save', email: 'a@b.c' })).resolves.toBe('in-use');
    await expect(methods.registerIdentityProviderAccount({ intent: 'resend' })).resolves.toBeUndefined();
  });

  it('is left with the reason given, and a logout that failed rejects', async () => {
    await methods.logout({ reason: 'loggedOutAutomatically' });
    expect(logout).toHaveBeenCalledWith('loggedOutAutomatically');
    logout.mockRejectedValueOnce(new Error('offline'));
    await expect(methods.logout()).rejects.toThrow();
  });

  it('rejects when the writer failed, so that a screen says so', async () => {
    auth.setPassword.mockRejectedValue(new Error('offline'));
    auth.verifySecondFactor.mockRejectedValue(new Error('offline'));
    await expect(methods.setPassword({ password: 'new' })).rejects.toThrow();
    await expect(methods.verifySecondFactor({ code: '123456' })).rejects.toThrow();
  });
});
