import { describe, expect, it } from 'vitest';
import { describeFailure, say } from './failureDetail.ts';

describe('describeFailure', () => {
  it('keeps a name and a code that are short tokens, and never the message', () => {
    const error = Object.assign(new Error('no user for someone@example.test'), { code: 'email_exists' });
    expect(describeFailure(error)).toStrictEqual({ name: 'Error', code: 'email_exists' });
  });

  it('drops a name or code that could carry an address or spaces', () => {
    expect(describeFailure({ name: 'someone@example.test', code: 'a code with spaces' })).toStrictEqual({});
    expect(describeFailure({ code: 'x'.repeat(65) })).toStrictEqual({});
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
