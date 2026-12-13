/**
 * Required-environment-variable tests.
 *
 * The defect this guards is a `Deno.env.get('X') || fallback` chain: an operator who never set `X` gets the fallback silently, and the deployment looks configured because nothing complains. `requireEnv` replaces the silence with a throw that names the variable, so the failure is legible in a log instead of being inferred from a wrong result days later.
 *
 * Two boundaries carry the whole design and both are asserted here. An empty string is unconfigured, not configured-to-empty -- an operator who writes `SITE_URL=` in a `.env` has not chosen an origin. A value that merely READS as falsy, such as `'0'` or `'false'`, is configured and is returned unchanged -- a naive truthiness test would swallow a legitimate port `0` or a legitimate `false` flag, which is the same class of bug in the opposite direction.
 */

import { describe, expect, it } from 'vitest';
import { requireEnv, requireSmtpEnv } from './envConfig';

/** Run `fn`, return the Error it threw, and fail loudly if it did not throw at all. */
function captureError(fn: () => unknown): Error {
  try {
    fn();
  } catch (error) {
    return error as Error;
  }
  throw new Error('Expected the call to throw, but it returned normally.');
}

describe('requireEnv', () => {
  it('throws naming the variable when the value is undefined', () => {
    const error = captureError(() => requireEnv('SITE_URL', undefined));

    expect(error.message).toContain('SITE_URL');
    expect(error).toMatchObject({ code: 'ERR_ENV_UNCONFIGURED', variable: 'SITE_URL' });
  });

  it('treats an empty string as unconfigured rather than as configured-to-empty', () => {
    // The adjacency case. `SITE_URL=` in a `.env` file is an operator who has not chosen an origin, so it must fail the same way an absent variable does -- otherwise the loud failure is one keystroke away from being silent again.
    const error = captureError(() => requireEnv('SITE_URL', ''));

    expect(error.message).toContain('SITE_URL');
    expect(error).toMatchObject({ code: 'ERR_ENV_UNCONFIGURED', variable: 'SITE_URL' });
  });

  it('returns a configured value unchanged', () => {
    expect(requireEnv('SITE_URL', 'https://vaa.example')).toBe('https://vaa.example');
  });

  it('returns values that merely read as falsy, because only undefined and the empty string are missing', () => {
    // A truthiness test here would reject a legitimate port `0` and a legitimate `false` flag. The set of missing values is exactly two, and it is closed on purpose.
    expect(requireEnv('SMTP_PORT', '0')).toBe('0');
    expect(requireEnv('X', 'false')).toBe('false');
  });

  it('names the variable and nothing else, so the message carries no value, host or URL', () => {
    // The Edge Functions that call this run behind an admin check but return their error text to the caller, so a message quoting the configured origin would hand out deployment topology in exchange for a misconfiguration.
    const error = captureError(() => requireEnv('SITE_URL', ''));

    expect(error.message).toBe('Missing required environment variable: SITE_URL.');
    expect(error.message).not.toMatch(/https?:\/\//);
  });
});

describe('requireSmtpEnv', () => {
  const COMPLETE: Record<string, string> = {
    SMTP_HOST: 'smtp.example',
    SMTP_PORT: '587',
    SMTP_FROM: 'sender@example.test'
  };

  /** A reader of `values` that records each name it is asked for. */
  function readerOf(values: Record<string, string | undefined>, asked: Array<string> = []) {
    return (name: string): string | undefined => {
      asked.push(name);
      return values[name];
    };
  }

  it('returns the host, the port and the sender when all three are configured', () => {
    expect(requireSmtpEnv(readerOf(COMPLETE))).toStrictEqual({
      host: 'smtp.example',
      port: '587',
      from: 'sender@example.test'
    });
  });

  for (const missing of [undefined, '']) {
    for (const name of ['SMTP_HOST', 'SMTP_PORT', 'SMTP_FROM']) {
      it(`throws naming ${name} when it is ${missing === undefined ? 'unset' : 'empty'}`, () => {
        const error = captureError(() => requireSmtpEnv(readerOf({ ...COMPLETE, [name]: missing })));
        expect(error).toMatchObject({ code: 'ERR_ENV_UNCONFIGURED', variable: name });
      });
    }
  }

  it('names the first missing variable, in the order host, port, sender', () => {
    expect(captureError(() => requireSmtpEnv(readerOf({})))).toMatchObject({ variable: 'SMTP_HOST' });
    expect(captureError(() => requireSmtpEnv(readerOf({ SMTP_HOST: 'smtp.example' })))).toMatchObject({
      variable: 'SMTP_PORT'
    });
  });

  it('asks for nothing but the three variables, in order', () => {
    const asked: Array<string> = [];
    requireSmtpEnv(readerOf(COMPLETE, asked));
    expect(asked).toStrictEqual(['SMTP_HOST', 'SMTP_PORT', 'SMTP_FROM']);
  });
});
