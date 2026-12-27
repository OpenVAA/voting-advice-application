import { afterEach, describe, expect, it, vi } from 'vitest';
import { requireEnv } from './envConfig.ts';
import { bindLog, describeFailure, makeLog, say, sendLogged } from './failureDetail.ts';
import type { LogFields } from './failureDetail.ts';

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
    say(deps, 'with fields', { project: 'p', event: 'call', status: 200 });
    expect(lines).toStrictEqual([
      ['plain'],
      ['with detail', { code: 'x' }],
      ['with fields', { project: 'p', event: 'call', status: 200 }]
    ]);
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

const P1 = '11111111-1111-4111-8111-111111111111';
const P2 = '22222222-2222-4222-8222-222222222222';

/** Capture the console's error stream and answer each written line parsed, asserting it is one argument of JSON. */
function captureLines(): () => Array<Record<string, unknown>> {
  const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  return () =>
    error.mock.calls.map((call) => {
      expect(call).toHaveLength(1);
      expect(typeof call[0]).toBe('string');
      expect(String(call[0])).not.toContain('\n');
      return JSON.parse(String(call[0])) as Record<string, unknown>;
    });
}

describe('makeLog', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes one JSON object per line, holding the function and the message', () => {
    const lines = captureLines();
    makeLog('account-access')('a fixed message');
    makeLog('account-access')('another fixed message', {});
    expect(lines()).toStrictEqual([
      { fn: 'account-access', msg: 'a fixed message' },
      { fn: 'account-access', msg: 'another fixed message' }
    ]);
  });

  it('writes the project and the call members beside the message', () => {
    const lines = captureLines();
    makeLog('account-access')('call', { project: P1, event: 'call', operation: 'request-link', status: 200 });
    expect(lines()).toStrictEqual([
      { fn: 'account-access', msg: 'call', project: P1, event: 'call', operation: 'request-link', status: 200 }
    ]);
  });

  it('writes the mail members beside the message', () => {
    const lines = captureLines();
    makeLog('contestant-admin')('mail', { project: P1, event: 'mail', mail: 'signIn', locale: 'fi', outcome: 'sent' });
    expect(lines()).toStrictEqual([
      { fn: 'contestant-admin', msg: 'mail', project: P1, event: 'mail', mail: 'signIn', locale: 'fi', outcome: 'sent' }
    ]);
  });

  it('drops a project that is not a uuid', () => {
    const lines = captureLines();
    makeLog('account-access')('a fixed message', { project: 'not-a-uuid' });
    makeLog('account-access')('a fixed message', { project: 'someone@example.test' });
    expect(lines()).toStrictEqual([
      { fn: 'account-access', msg: 'a fixed message' },
      { fn: 'account-access', msg: 'a fixed message' }
    ]);
  });

  it('writes the deployment scope, and drops any other scope', () => {
    const lines = captureLines();
    const log = makeLog('account-access');
    log('a fixed message', { scope: 'deployment' });
    log('a fixed message', { scope: 'project' } as unknown as LogFields);
    expect(lines()).toStrictEqual([
      { fn: 'account-access', msg: 'a fixed message', scope: 'deployment' },
      { fn: 'account-access', msg: 'a fixed message' }
    ]);
  });

  it('drops every string member that is not a short token, and a status that is not an integer', () => {
    const lines = captureLines();
    const log = makeLog('account-access');
    log('a fixed message', { operation: 'has space' });
    log('a fixed message', { mail: 'someone@example.test', locale: 'x'.repeat(65) });
    log('a fixed message', { status: 200.5 });
    log('a fixed message', { status: '200' as unknown as number });
    expect(lines()).toStrictEqual(Array(4).fill({ fn: 'account-access', msg: 'a fixed message' }));
  });

  it('drops a member it does not know', () => {
    const lines = captureLines();
    makeLog('account-access')('a fixed message', { recipient: 'free text' } as unknown as Record<string, never>);
    expect(lines()).toStrictEqual([{ fn: 'account-access', msg: 'a fixed message' }]);
  });

  it('writes the name, the code and the variable of a failure as describeFailure gave them', () => {
    const lines = captureLines();
    let thrown: unknown;
    try {
      requireEnv('SMTP_HOST', undefined);
    } catch (error) {
      thrown = error;
    }
    makeLog('account-access')('a fixed message', describeFailure(thrown));
    makeLog('account-access')('a fixed message', { name: 'AuthApiError', code: 'email_exists' });
    expect(lines()).toStrictEqual([
      {
        fn: 'account-access',
        msg: 'a fixed message',
        name: 'Error',
        code: 'ERR_ENV_UNCONFIGURED',
        variable: 'SMTP_HOST'
      },
      { fn: 'account-access', msg: 'a fixed message', name: 'AuthApiError', code: 'email_exists' }
    ]);
  });

  it('writes each line with its own project', () => {
    const lines = captureLines();
    const log = makeLog('account-access');
    log('call', { project: P1, event: 'call' });
    log('call', { project: P2, event: 'call' });
    expect(lines().map((line) => line.project)).toStrictEqual([P1, P2]);
  });
});

describe('bindLog', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes the bound project on a line with no members, on a failure line, and over a project the call site passes', () => {
    const lines = captureLines();
    const bound = bindLog(makeLog('account-access'), { project: P1 });
    bound('a fixed message');
    bound('a failure', describeFailure(Object.assign(new Error('x'), { code: 'email_exists' })));
    bound('a call', { project: P2, event: 'call', status: 200 });
    expect(lines()).toStrictEqual([
      { fn: 'account-access', msg: 'a fixed message', project: P1 },
      { fn: 'account-access', msg: 'a failure', project: P1, name: 'Error', code: 'email_exists' },
      { fn: 'account-access', msg: 'a call', project: P1, event: 'call', status: 200 }
    ]);
  });

  it('writes the deployment scope and no project, whatever project or scope the call site passes', () => {
    const lines = captureLines();
    const bound = bindLog(makeLog('account-access'), { scope: 'deployment' });
    bound('a fixed message');
    bound('call', { project: P1, event: 'call', operation: 'request-recovery', status: 200 });
    expect(lines()).toStrictEqual([
      { fn: 'account-access', msg: 'a fixed message', scope: 'deployment' },
      {
        fn: 'account-access',
        msg: 'call',
        scope: 'deployment',
        event: 'call',
        operation: 'request-recovery',
        status: 200
      }
    ]);
  });

  it('writes no scope on a line bound to a project', () => {
    const lines = captureLines();
    bindLog(makeLog('account-access'), { project: P1 })('a fixed message', { scope: 'deployment' });
    expect(lines()).toStrictEqual([{ fn: 'account-access', msg: 'a fixed message', project: P1 }]);
  });

  it('keeps two bound loggers apart when their lines interleave', () => {
    const lines = captureLines();
    const log = makeLog('account-access');
    const one = bindLog(log, { project: P1 });
    const two = bindLog(log, { project: P2 });
    one('a');
    two('b');
    one('c');
    expect(lines().map((line) => [line.msg, line.project])).toStrictEqual([
      ['a', P1],
      ['b', P2],
      ['c', P1]
    ]);
  });

  it('carries the project through say', () => {
    const lines = captureLines();
    say({ log: bindLog(makeLog('account-access'), { project: P1 }) }, 'a fixed message', { code: 'x' });
    expect(lines()).toStrictEqual([{ fn: 'account-access', msg: 'a fixed message', project: P1, code: 'x' }]);
  });
});

describe('sendLogged', () => {
  const LINE = { mail: 'signIn', locale: 'fi' };
  async function countMail(): Promise<void> {}

  it('writes one sent line after the send resolved', async () => {
    const order: Array<unknown> = [];
    await sendLogged({ log: (...args) => order.push(args), countMail }, LINE, async () => order.push('send'));
    expect(order).toStrictEqual(['send', ['mail', { event: 'mail', ...LINE, outcome: 'sent' }]]);
  });

  it('writes one failed line with the name and the code of the failure, and rejects with it', async () => {
    const lines: Array<unknown> = [];
    const refusal = Object.assign(new Error('refused someone@example.test'), { code: 'EENVELOPE' });
    await expect(
      sendLogged({ log: (...args) => lines.push(args), countMail }, LINE, () => Promise.reject(refusal))
    ).rejects.toBe(refusal);
    expect(lines).toStrictEqual([
      ['mail', { event: 'mail', ...LINE, outcome: 'failed', name: 'Error', code: 'EENVELOPE' }]
    ]);
  });

  it('writes a send that throws before it answers as failed', async () => {
    const lines: Array<[string, LogFields | undefined]> = [];
    await expect(
      sendLogged({ log: (message, fields) => lines.push([message, fields]), countMail }, LINE, () => {
        throw new Error('no transport');
      })
    ).rejects.toThrow('no transport');
    expect(lines.map(([, fields]) => fields?.outcome)).toStrictEqual(['failed']);
  });

  it('is not changed by a logger that throws', async () => {
    const deps = {
      log: () => {
        throw new Error('log down');
      },
      countMail
    };
    await expect(sendLogged(deps, LINE, async () => undefined)).resolves.toBeUndefined();
  });

  it('counts the mail by its kind, sent or failed', async () => {
    const counted: Array<unknown> = [];
    const deps = {
      log: () => undefined,
      countMail: async (...args: Array<unknown>) => void counted.push(args)
    };
    await sendLogged(deps, LINE, async () => undefined);
    await expect(sendLogged(deps, LINE, () => Promise.reject(new Error('refused')))).rejects.toThrow('refused');
    expect(counted).toStrictEqual([
      ['signIn', 'sent'],
      ['signIn', 'failed']
    ]);
  });

  it('a mail that could not be counted is still sent, and the failure is logged', async () => {
    const lines: Array<unknown> = [];
    const deps = {
      log: (...args: Array<unknown>) => void lines.push(args),
      countMail: () => Promise.reject(Object.assign(new Error('no such function'), { code: 'PGRST202' }))
    };
    await expect(sendLogged(deps, LINE, async () => undefined)).resolves.toBeUndefined();
    expect(lines.at(-1)).toStrictEqual(['the mail could not be counted', { name: 'Error', code: 'PGRST202' }]);
  });
});
