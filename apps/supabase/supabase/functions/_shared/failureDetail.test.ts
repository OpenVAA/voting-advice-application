import { describe, expect, it } from 'vitest';
import { describeFailure } from './failureDetail.ts';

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
