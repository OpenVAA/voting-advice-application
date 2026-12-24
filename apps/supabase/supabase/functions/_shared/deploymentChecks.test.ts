/**
 * The deployment checks: which served settings count as closed, how each question is asked of the auth service, and that a yes is believed for a bounded time only.
 */

import { describe, expect, it } from 'vitest';
import {
  createExpiringPositive,
  createRedirectCheck,
  createSignUpCheck,
  isSignUpClosed,
  REDIRECT_CHECK_TTL_MS,
  SIGN_UP_CHECK_TTL_MS
} from './deploymentChecks.ts';

const ACCESS = Object.freeze({ url: 'http://127.0.0.1:54321', apikey: 'publishable-key' });
const CONFIRM_PAGE = 'http://localhost:5173/en/auth/confirm';

/** A fetch that answers each call with the next of the given answers and records what it was asked. */
function scriptedFetch(answers: Array<() => Response>) {
  const asked: Array<{ url: string; init: RequestInit | undefined }> = [];
  const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
    asked.push({ url: String(input), init });
    const next = answers.shift();
    if (!next) throw new Error('no answer left');
    return next();
  }) as typeof fetch;
  return { asked, fetcher };
}

function settingsAnswer(body: unknown, status = 200) {
  return () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
function redirectAnswer(location: string | null) {
  return () => new Response(null, { status: 303, headers: location === null ? {} : { location } });
}

describe('isSignUpClosed', () => {
  it('is true for the closed configuration', () => {
    expect(isSignUpClosed({ disable_signup: true, mailer_autoconfirm: false })).toBe(true);
  });

  it('ignores the other keys of the settings', () => {
    expect(
      isSignUpClosed({
        disable_signup: true,
        mailer_autoconfirm: false,
        external: { email: true },
        phone_autoconfirm: true
      })
    ).toBe(true);
  });

  it.each([
    ['public sign-up open', { disable_signup: false, mailer_autoconfirm: false }],
    ['addresses confirmed without a mail', { disable_signup: true, mailer_autoconfirm: true }],
    ['both keys wrong', { disable_signup: false, mailer_autoconfirm: true }],
    ['disable_signup missing', { mailer_autoconfirm: false }],
    ['mailer_autoconfirm missing', { disable_signup: true }],
    ['both keys missing', {}],
    ["disable_signup the string 'true'", { disable_signup: 'true', mailer_autoconfirm: false }],
    ["mailer_autoconfirm the string 'false'", { disable_signup: true, mailer_autoconfirm: 'false' }],
    ['disable_signup the number 1', { disable_signup: 1, mailer_autoconfirm: false }],
    ['mailer_autoconfirm the number 0', { disable_signup: true, mailer_autoconfirm: 0 }],
    ['mailer_autoconfirm null', { disable_signup: true, mailer_autoconfirm: null }],
    ['null', null],
    ['undefined', undefined],
    ['a string', '{"disable_signup":true,"mailer_autoconfirm":false}'],
    ['a boolean', true],
    ['an array', [{ disable_signup: true, mailer_autoconfirm: false }]]
  ])('is false for %s', (_label, settings) => {
    expect(isSignUpClosed(settings)).toBe(false);
  });
});

describe('the lifetimes', () => {
  it('believes a closed sign-up for at most 60 seconds', () => {
    expect(SIGN_UP_CHECK_TTL_MS).toBeGreaterThan(0);
    expect(SIGN_UP_CHECK_TTL_MS).toBeLessThanOrEqual(60000);
  });

  it('believes an admitted redirect for ten minutes', () => {
    expect(REDIRECT_CHECK_TTL_MS).toBe(600000);
  });
});

describe('createExpiringPositive', () => {
  function clocked(ttlMs: number) {
    const clock = { time: 1_000_000 };
    return { clock, memory: createExpiringPositive(ttlMs, () => clock.time) };
  }

  it('answers stale for a key never remembered', () => {
    const { memory } = clocked(SIGN_UP_CHECK_TTL_MS);
    expect(memory.isFresh('sign-up')).toBe(false);
  });

  it('answers fresh just before the lifetime ends and stale at it', () => {
    const { clock, memory } = clocked(SIGN_UP_CHECK_TTL_MS);
    memory.remember('sign-up');
    expect(memory.isFresh('sign-up')).toBe(true);

    clock.time += SIGN_UP_CHECK_TTL_MS - 1;
    expect(memory.isFresh('sign-up')).toBe(true);

    clock.time += 1;
    expect(memory.isFresh('sign-up')).toBe(false);

    clock.time += 10 * SIGN_UP_CHECK_TTL_MS;
    expect(memory.isFresh('sign-up')).toBe(false);
  });

  it('keeps each key’s time apart', () => {
    const { clock, memory } = clocked(1000);
    memory.remember('http://localhost:5173/en/auth/confirm');
    clock.time += 600;
    memory.remember('http://localhost:5173/fi/auth/confirm');
    clock.time += 600;

    expect(memory.isFresh('http://localhost:5173/en/auth/confirm')).toBe(false);
    expect(memory.isFresh('http://localhost:5173/fi/auth/confirm')).toBe(true);
    expect(memory.isFresh('http://localhost:5173/sv/auth/confirm')).toBe(false);
  });

  it('starts a new lifetime when an answer is remembered again', () => {
    const { clock, memory } = clocked(1000);
    memory.remember('key');
    clock.time += 900;
    memory.remember('key');
    clock.time += 900;
    expect(memory.isFresh('key')).toBe(true);
  });

  it('answers stale when the clock has moved backwards past the remembered time', () => {
    const { clock, memory } = clocked(1000);
    memory.remember('key');
    clock.time -= 5000;
    expect(memory.isFresh('key')).toBe(false);
  });

  it('offers no way to remember a negative answer', () => {
    const { memory } = clocked(1000);
    expect(Object.keys(memory).sort()).toEqual(['isFresh', 'remember']);
  });

  it('shares nothing between two memories', () => {
    const first = createExpiringPositive(1000, () => 0);
    const second = createExpiringPositive(1000, () => 0);
    first.remember('key');
    expect(second.isFresh('key')).toBe(false);
  });
});

describe('createSignUpCheck', () => {
  it('asks the settings endpoint with the publishable key and answers what the settings say', async () => {
    const { asked, fetcher } = scriptedFetch([settingsAnswer({ disable_signup: true, mailer_autoconfirm: false })]);
    const check = createSignUpCheck({ access: () => ACCESS, fetch: fetcher });
    expect(await check()).toBe(true);
    expect(asked).toHaveLength(1);
    expect(asked[0].url).toBe(`${ACCESS.url}/auth/v1/settings`);
    expect(asked[0].init?.headers).toEqual({ apikey: ACCESS.apikey });
  });

  it('believes a yes within its lifetime and asks again after it', async () => {
    const clock = { time: 0 };
    const closed = settingsAnswer({ disable_signup: true, mailer_autoconfirm: false });
    const { asked, fetcher } = scriptedFetch([closed, closed]);
    const check = createSignUpCheck({ access: () => ACCESS, now: () => clock.time, fetch: fetcher });
    expect(await check()).toBe(true);
    clock.time += SIGN_UP_CHECK_TTL_MS - 1;
    expect(await check()).toBe(true);
    expect(asked).toHaveLength(1);
    clock.time += 1;
    expect(await check()).toBe(true);
    expect(asked).toHaveLength(2);
  });

  it('remembers no no, and answers no for open settings and for an unsuccessful status', async () => {
    const { asked, fetcher } = scriptedFetch([
      settingsAnswer({ disable_signup: false, mailer_autoconfirm: false }),
      settingsAnswer({ disable_signup: true, mailer_autoconfirm: false }, 500)
    ]);
    const check = createSignUpCheck({ access: () => ACCESS, fetch: fetcher });
    expect(await check()).toBe(false);
    expect(await check()).toBe(false);
    expect(asked).toHaveLength(2);
  });

  it('rejects when the request fails', async () => {
    const { fetcher } = scriptedFetch([]);
    await expect(createSignUpCheck({ access: () => ACCESS, fetch: fetcher })()).rejects.toThrow();
  });
});

describe('createRedirectCheck', () => {
  it('asks a verification with a token no user holds and the confirm page as its redirect target, without following it', async () => {
    const { asked, fetcher } = scriptedFetch([redirectAnswer(`${CONFIRM_PAGE}#error=access_denied`)]);
    const check = createRedirectCheck({ access: () => ACCESS, fetch: fetcher });
    expect(await check(CONFIRM_PAGE)).toBe(true);
    const question = new URL(asked[0].url);
    expect(`${question.origin}${question.pathname}`).toBe(`${ACCESS.url}/auth/v1/verify`);
    expect(question.searchParams.get('type')).toBe('magiclink');
    expect(question.searchParams.get('redirect_to')).toBe(CONFIRM_PAGE);
    expect(question.searchParams.get('token')).not.toBe('');
    expect(asked[0].init).toMatchObject({ headers: { apikey: ACCESS.apikey }, redirect: 'manual' });
  });

  it('answers no for a redirect to the site URL or none, and remembers no no', async () => {
    const { asked, fetcher } = scriptedFetch([redirectAnswer('http://localhost:5173/'), redirectAnswer(null)]);
    const check = createRedirectCheck({ access: () => ACCESS, fetch: fetcher });
    expect(await check(CONFIRM_PAGE)).toBe(false);
    expect(await check(CONFIRM_PAGE)).toBe(false);
    expect(asked).toHaveLength(2);
  });

  it('remembers a yes per confirm page URL for its lifetime', async () => {
    const clock = { time: 0 };
    const other = 'http://localhost:5173/fi/auth/confirm';
    const { asked, fetcher } = scriptedFetch([
      redirectAnswer(CONFIRM_PAGE),
      redirectAnswer(other),
      redirectAnswer(CONFIRM_PAGE)
    ]);
    const check = createRedirectCheck({ access: () => ACCESS, now: () => clock.time, fetch: fetcher });
    expect(await check(CONFIRM_PAGE)).toBe(true);
    expect(await check(CONFIRM_PAGE)).toBe(true);
    expect(await check(other)).toBe(true);
    expect(asked).toHaveLength(2);
    clock.time += REDIRECT_CHECK_TTL_MS;
    expect(await check(CONFIRM_PAGE)).toBe(true);
    expect(asked).toHaveLength(3);
  });
});
