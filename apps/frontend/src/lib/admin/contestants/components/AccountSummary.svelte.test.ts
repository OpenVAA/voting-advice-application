/**
 * `AccountSummary.svelte`: one account of a contestant, with every field of its support summary and the controls an admin uses on it.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ContestantAccountDetail } from '@openvaa/app-shared';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return 'en';
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

const { AccountSummary } = await import('./index');

const USER = '00000000-0000-4000-8000-0000000000a1';

function account(overrides: Partial<ContestantAccountDetail> = {}): ContestantAccountDetail {
  return {
    user_id: USER,
    email: 'anna@example.org',
    email_confirmed: true,
    password_set: true,
    sign_in_method: 'email',
    last_sign_in_at: '2026-11-30T10:00:00.000Z',
    preferred_locale: 'fi',
    masked_identifier: null,
    privileged: false,
    ...overrides
  };
}

let component: ReturnType<typeof mount> | undefined;
let target: HTMLElement;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(detail: ContestantAccountDetail, revealed?: string | null): HTMLElement {
  target = document.body.appendChild(document.createElement('div'));
  component = mount(AccountSummary, {
    target,
    props: { account: detail, contestantName: 'Anna Aalto', revealed, submit: () => undefined }
  });
  flushSync();
  return target;
}

function field(target: HTMLElement, name: string): string {
  return target.querySelector(`[data-testid="admin-contestant-account-${name}"]`)?.textContent?.trim() ?? '';
}

describe('AccountSummary', () => {
  it('renders every summary field of an email account', () => {
    const target = render(account());
    expect(field(target, 'email')).toContain('anna@example.org');
    expect(field(target, 'email-confirmed')).toBe('adminApp.contestants.account.emailConfirmed');
    expect(field(target, 'password')).toBe('adminApp.contestants.account.passwordSet');
    expect(field(target, 'method')).toBe('adminApp.contestants.account.methods.email');
    expect(field(target, 'last-sign-in')).not.toBe('');
    expect(field(target, 'last-sign-in')).not.toBe('adminApp.contestants.account.neverSignedIn');
    expect(field(target, 'locale')).toBe('fi');
  });

  it('says so for no address, no password, no sign-in and an unconfirmed address', () => {
    const target = render(
      account({
        email: null,
        email_confirmed: false,
        password_set: false,
        last_sign_in_at: null,
        preferred_locale: null
      })
    );
    expect(field(target, 'email')).toBe('adminApp.contestants.account.noEmail');
    expect(field(target, 'email-confirmed')).toBe('adminApp.contestants.account.emailUnconfirmed');
    expect(field(target, 'password')).toBe('adminApp.contestants.account.passwordNotSet');
    expect(field(target, 'last-sign-in')).toBe('adminApp.contestants.account.neverSignedIn');
  });

  it('shows the masked identifier of an identity-provider account, and the full one once revealed', () => {
    const masked = render(account({ sign_in_method: 'identity-provider', masked_identifier: '123***89' }));
    expect(field(masked, 'method')).toBe('adminApp.contestants.account.methods.identityProvider');
    expect(field(masked, 'identifier')).toBe('123***89');
    expect(masked.querySelector('[data-testid="admin-contestant-reveal"]')).not.toBeNull();
    unmount(component!);
    component = undefined;
    target.remove();

    const revealed = render(
      account({ sign_in_method: 'identity-provider', masked_identifier: '123***89' }),
      '12345689'
    );
    expect(field(revealed, 'identifier')).toBe('12345689');
    expect(revealed.querySelector('[data-testid="admin-contestant-reveal"]')).toBeNull();
  });

  it('offers reveal, change address, send link, copy link and detach for an account that is not privileged', () => {
    const target = render(account({ masked_identifier: '123***89' }));
    for (const control of ['reveal', 'change-address', 'send-link', 'copy-link', 'detach'])
      expect(target.querySelector(`[data-testid="admin-contestant-${control}"]`), control).not.toBeNull();
    const userIds = Array.from(target.querySelectorAll<HTMLInputElement>('input[type="hidden"][name="userId"]')).map(
      (input) => input.value
    );
    expect(userIds.length).toBeGreaterThanOrEqual(4);
    expect(new Set(userIds)).toEqual(new Set([USER]));
  });

  it('names the person and the contestant in the detach confirmation', () => {
    const target = render(account());
    const dialog = document.body.querySelector('[data-testid="admin-contestant-detach-body"]')?.closest('dialog');
    expect(dialog).toBeTruthy();
    expect(dialog!.textContent).toContain('adminApp.contestants.dialogs.detach.body');
    expect(dialog!.textContent).toContain('anna@example.org');
    expect(dialog!.textContent).toContain('Anna Aalto');
    expect(target).toBeTruthy();
  });

  it('shows a privileged account without the controls that would change it', () => {
    const target = render(account({ privileged: true, masked_identifier: '123***89' }));
    expect(target.textContent).toContain('adminApp.contestants.account.privileged');
    for (const control of ['reveal', 'change-address', 'send-link', 'copy-link', 'detach'])
      expect(target.querySelector(`[data-testid="admin-contestant-${control}"]`), control).toBeNull();
  });
});
