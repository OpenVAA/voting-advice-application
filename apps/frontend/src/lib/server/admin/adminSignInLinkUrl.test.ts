// @vitest-environment node
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { adminSignInLinkUrl } from './adminSignInLinkUrl';

/** The Edge Functions' link builder. The frontend cannot import the Deno module, so its path is read as text. */
const SIGN_IN_LINK_SOURCE = readFileSync(
  fileURLToPath(new URL('../../../../../supabase/supabase/functions/_shared/signInLink.ts', import.meta.url)),
  'utf8'
);

describe('adminSignInLinkUrl', () => {
  it('names the locale and the page', () => {
    expect(adminSignInLinkUrl({ origin: 'https://admin.example.org', locale: 'fi' })).toBe(
      'https://admin.example.org/fi/admin/forgot-password'
    );
  });

  it('answers the address the invitation mail holds', () => {
    const path = /adminForgotPassword: '([^']+)'/.exec(SIGN_IN_LINK_SOURCE)?.[1];
    expect(path).toBeDefined();
    expect(adminSignInLinkUrl({ origin: 'https://admin.example.org', locale: 'en' })).toBe(
      `https://admin.example.org/en${path}`
    );
  });
});
