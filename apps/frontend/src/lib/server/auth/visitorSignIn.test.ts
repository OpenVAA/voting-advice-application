import { beforeEach, describe, expect, it, vi } from 'vitest';
import { visitorSignInOf } from './visitorSignIn';

const constants = vi.hoisted(() => ({ IDENTITY_CALLBACK_SERVER_SECRET: undefined as string | undefined }));
vi.mock('#lib/server/constants.ts', () => ({ constants }));

describe('visitorSignInOf', () => {
  beforeEach(() => {
    constants.IDENTITY_CALLBACK_SERVER_SECRET = 'server-secret-fixture-0123456789';
  });

  it("answers the credential the function derives from the same secret, and the request's address", () => {
    expect(visitorSignInOf({ getClientAddress: () => '203.0.113.7' })).toEqual({
      // The value `signIn.test.ts` of the `password-sign-in` function presents for the same secret.
      serverCredential: 'AuPqKxc9AlaT7-NO0KB5Il_zjgrvreiwz-ibflzAZMY',
      address: '203.0.113.7'
    });
  });

  it('answers no address when the request has none', () => {
    function getClientAddress(): string {
      throw new Error('no address');
    }
    expect(visitorSignInOf({ getClientAddress })?.address).toBeUndefined();
  });

  it('answers nothing while the secret is unset', () => {
    constants.IDENTITY_CALLBACK_SERVER_SECRET = undefined;
    expect(visitorSignInOf({ getClientAddress: () => '203.0.113.7' })).toBeUndefined();
  });
});
