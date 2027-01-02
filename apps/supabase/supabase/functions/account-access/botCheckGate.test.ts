import { describe, expect, it, vi } from 'vitest';
import { botCheckRefusal } from './botCheckGate.ts';
import { CALLER_ADDRESS_HEADER } from './callerLimit.ts';
import { parseAccountAccessRequest } from './contract.ts';
import type { BotCheckResult } from '../_shared/botCheck.ts';

const HEADERS = new Headers({ [CALLER_ADDRESS_HEADER]: '203.0.113.7' });

const PROJECT = '00000000-0000-0000-0000-000000000001';
const LINK = parsed({
  operation: 'request-link',
  project_id: PROJECT,
  email: 'a@example.org',
  bot_check_token: 'token'
});
const RECOVERY = parsed({
  operation: 'request-recovery',
  project_id: PROJECT,
  email: 'a@example.org',
  bot_check_token: 'token'
});
const CENTRAL_RECOVERY = parsed({
  operation: 'request-recovery',
  app: 'admin',
  email: 'a@example.org',
  bot_check_token: 'token'
});

function parsed(body: unknown) {
  return parseAccountAccessRequest(body)!;
}

function checkAnswering(result: BotCheckResult) {
  return vi.fn(async () => result);
}

describe('botCheckRefusal', () => {
  it('lets every request on while the check is off', async () => {
    expect(await botCheckRefusal(undefined, LINK, HEADERS)).toBeNull();
  });

  it.each([
    { operation: 'check-code', project_id: PROJECT, code: 'ABCD' },
    { operation: 'code-sign-in', project_id: PROJECT, code: 'ABCD', password: 'a password' },
    { operation: 'confirm-address', project_id: PROJECT, email: 'a@example.org' },
    { operation: 'mail-admin-invitation', invitation_id: PROJECT }
  ])('does not check $operation', async (body) => {
    const check = checkAnswering('failed');
    expect(await botCheckRefusal(check, parsed(body), HEADERS)).toBeNull();
    expect(check).not.toHaveBeenCalled();
  });

  it.each([
    ['a link request', LINK],
    ['a recovery', RECOVERY],
    ['a recovery that names no project', CENTRAL_RECOVERY]
  ])('checks the token of %s for the caller’s address', async (_, request) => {
    const check = checkAnswering('passed');
    expect(await botCheckRefusal(check, request, HEADERS)).toBeNull();
    expect(check).toHaveBeenCalledExactlyOnceWith('token', '203.0.113.7');
  });

  it('refuses a token that does not pass with 422, and answers 503 when the provider could not be asked', async () => {
    expect(await botCheckRefusal(checkAnswering('failed'), LINK, new Headers())).toEqual({
      status: 422,
      body: { error: 'bot-check-failed' }
    });
    expect(await botCheckRefusal(checkAnswering('unavailable'), RECOVERY, HEADERS)).toEqual({
      status: 503,
      body: { error: 'bot-check-unavailable' }
    });
  });
});
