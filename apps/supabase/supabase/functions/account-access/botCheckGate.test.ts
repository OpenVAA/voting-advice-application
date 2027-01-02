import { describe, expect, it, vi } from 'vitest';
import { botCheckRefusal } from './botCheckGate.ts';
import { CALLER_ADDRESS_HEADER } from './callerLimit.ts';
import type { BotCheckResult } from '../_shared/botCheck.ts';

const HEADERS = new Headers({ [CALLER_ADDRESS_HEADER]: '203.0.113.7' });

function checkAnswering(result: BotCheckResult) {
  return vi.fn(async () => result);
}

describe('botCheckRefusal', () => {
  it('lets every request on while the check is off', async () => {
    expect(await botCheckRefusal(undefined, 'request-link', {}, HEADERS)).toBeNull();
  });

  it.each(['check-code', 'code-sign-in', 'confirm-address', 'mail-admin-invitation'] as const)(
    'does not check %s',
    async (operation) => {
      const check = checkAnswering('failed');
      expect(await botCheckRefusal(check, operation, {}, HEADERS)).toBeNull();
      expect(check).not.toHaveBeenCalled();
    }
  );

  it.each(['request-link', 'request-recovery'] as const)(
    'checks the token of %s for the caller’s address',
    async (operation) => {
      const check = checkAnswering('passed');
      expect(await botCheckRefusal(check, operation, { captcha_token: 'token' }, HEADERS)).toBeNull();
      expect(check).toHaveBeenCalledExactlyOnceWith('token', '203.0.113.7');
    }
  );

  it('refuses a token that does not pass with 422, and answers 503 when the provider could not be asked', async () => {
    expect(await botCheckRefusal(checkAnswering('failed'), 'request-link', {}, new Headers())).toEqual({
      status: 422,
      body: { error: 'bot-check-failed' }
    });
    expect(await botCheckRefusal(checkAnswering('unavailable'), 'request-recovery', {}, HEADERS)).toEqual({
      status: 503,
      body: { error: 'bot-check-unavailable' }
    });
  });
});
