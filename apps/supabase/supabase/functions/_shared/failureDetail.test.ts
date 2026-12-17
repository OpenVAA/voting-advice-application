import { afterEach, describe, expect, it, vi } from 'vitest';
import { requireEnv } from './envConfig.ts';
import { describeFailure, makeLog, say } from './failureDetail.ts';

describe('describeFailure', () => {
  it('keeps a name and a code that are short tokens, and never the message', () => {
    const error = Object.assign(new Error('no user for someone@example.test'), { code: 'email_exists' });
    expect(describeFailure(error)).toStrictEqual({ name: 'Error', code: 'email_exists' });
  });

  it('drops a name or code that could carry an address or spaces', () => {
    expect(describeFailure({ name: 'someone@example.test', code: 'a code with spaces' })).toStrictEqual({});
    expect(describeFailure({ code: 'x'.repeat(65) })).toStrictEqual({});
  });

  it('names the unset variable of an environment error', () => {
    let thrown: unknown;
    try {
      requireEnv('SMTP_HOST', undefined);
    } catch (error) {
      thrown = error;
    }
    expect(describeFailure(thrown)).toStrictEqual({
      name: 'Error',
      code: 'ERR_ENV_UNCONFIGURED',
      variable: 'SMTP_HOST'
    });
  });

  it('keeps a variable only for an environment error, and only when it is a short token', () => {
    expect(describeFailure({ name: 'Error', code: 'OTHER', variable: 'SMTP_HOST' })).toStrictEqual({
      name: 'Error',
      code: 'OTHER'
    });
    expect(describeFailure({ name: 'Error', variable: 'SMTP_HOST' })).toStrictEqual({ name: 'Error' });
    expect(describeFailure({ name: 'Error', code: 'ERR_ENV_UNCONFIGURED', variable: 'a@b c' })).toStrictEqual({
      name: 'Error',
      code: 'ERR_ENV_UNCONFIGURED'
    });
    expect(describeFailure({ code: 'ERR_ENV_UNCONFIGURED', variable: 42 })).toStrictEqual({
      code: 'ERR_ENV_UNCONFIGURED'
    });
  });

  it('answers nothing for a value that is not an object', () => {
    for (const value of [null, undefined, 'someone@example.test', 42]) expect(describeFailure(value)).toStrictEqual({});
  });
});

describe('say', () => {
  it('passes the message, and the detail only when one is given, to the logger', () => {
    const lines: Array<Array<unknown>> = [];
    const deps = { log: (...args: Array<unknown>) => void lines.push(args) };
    say(deps, 'plain');
    say(deps, 'with detail', { code: 'x' });
    expect(lines).toStrictEqual([['plain'], ['with detail', { code: 'x' }]]);
  });

  it('swallows a logger that throws', () => {
    const deps = {
      log: () => {
        throw new Error('log down');
      }
    };
    expect(() => say(deps, 'a line', { name: 'Error' })).not.toThrow();
  });
});

describe('makeLog', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes the prefix and the message, and nothing after them without a detail', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const log = makeLog('some-function:');
    log('a fixed message');
    log('another fixed message', {});
    expect(error.mock.calls).toStrictEqual([
      ['some-function: a fixed message'],
      ['some-function: another fixed message']
    ]);
  });

  it('writes the name and the code of a failure after the message, as JSON', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    makeLog('some-function:')('a fixed message', { name: 'AuthApiError', code: 'email_exists' });
    expect(error.mock.calls).toStrictEqual([
      ['some-function: a fixed message {"name":"AuthApiError","code":"email_exists"}']
    ]);
  });
});
