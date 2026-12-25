/**
 * `AccountSummary.svelte`: one account of a contestant, with every field of its support summary and the controls an admin uses on it.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ContestantAccountDetail } from '@openvaa/app-shared';
import type { AccountSummaryProps } from './AccountSummary.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const ui = vi.hoisted(() => ({ locale: 'en' }));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return ui.locale;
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
  ui.locale = 'en';
});

function render(detail: ContestantAccountDetail, revealed?: AccountSummaryProps['revealed']): HTMLElement {
  target = document.body.appendChild(document.createElement('div'));
  component = mount(AccountSummary, {
    target,
    props: { entityType: 'candidate', account: detail, contestantName: 'Anna Aalto', revealed, submit: () => undefined }
  });
  flushSync();
  return target;
}

function press(target: HTMLElement, testId: string): void {
  target.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`)!.click();
  flushSync();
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
    expect(field(target, 'locale')).toBe(new Intl.DisplayNames(['en'], { type: 'language' }).of('fi'));
  });

  it("names the account's language in the interface's language", () => {
    expect(field(render(account({ preferred_locale: 'sv' })), 'locale')).toBe('Swedish');
    unmount(component!);
    component = undefined;
    target.remove();
    ui.locale = 'fi';
    expect(field(render(account({ preferred_locale: 'sv' })), 'locale')).toBe('ruotsi');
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
    expect(field(target, 'locale')).toBe('–');
  });

  it('shows the masked identifier of an identity-provider account, and the full one once revealed', () => {
    const masked = render(account({ sign_in_method: 'identity-provider', masked_identifier: '123***89' }));
    expect(field(masked, 'method')).toBe('adminApp.contestants.account.methods.identityProvider');
    expect(field(masked, 'identifier')).toBe('123***89');
    expect(masked.querySelector('[data-testid="admin-contestant-reveal"]')).not.toBeNull();
    unmount(component!);
    component = undefined;
    target.remove();

    const revealed = render(account({ sign_in_method: 'identity-provider', masked_identifier: '123***89' }), {
      value: '12345689',
      personal_identifiers: { birth_date: '1990-01-15' }
    });
    expect(field(revealed, 'identifier')).toBe('12345689');
    expect(field(revealed, 'birth_date')).toBe('1990-01-15');
    expect(revealed.querySelector('[data-testid="admin-contestant-account-identity_code"]')).toBeNull();
    expect(revealed.querySelector('[data-testid="admin-contestant-reveal"]')).toBeNull();
  });

  it('offers reveal, change address, detach and both kinds of link, sent or copied, for an account that is not privileged', () => {
    const target = render(account({ masked_identifier: '123***89' }));
    for (const control of ['reveal', 'change-address', 'send-reset', 'copy-reset', 'send-link', 'copy-link', 'detach'])
      expect(target.querySelector(`[data-testid="admin-contestant-${control}"]`), control).not.toBeNull();
    const userIds = Array.from(target.querySelectorAll<HTMLInputElement>('input[type="hidden"][name="userId"]')).map(
      (input) => input.value
    );
    expect(userIds.length).toBeGreaterThanOrEqual(4);
    expect(new Set(userIds)).toEqual(new Set([USER]));
    const mails = Array.from(target.querySelectorAll<HTMLInputElement>('form[action="?/sendLink"] [name="mail"]'));
    expect(mails.map(({ value, form }) => [value, form?.textContent.trim()])).toEqual([
      ['recovery', 'adminApp.contestants.actions.sendReset'],
      ['sign-in', 'adminApp.contestants.actions.sendLink']
    ]);
  });

  it('names the person and the contestant in the detach prompt, in place of the button, and posts only on Confirm', async () => {
    const requestSubmit = vi.spyOn(HTMLFormElement.prototype, 'requestSubmit').mockImplementation(() => undefined);
    const target = render(account());
    expect(document.querySelector('[data-testid="admin-contestant-detach-body"]')).toBeNull();
    press(target, 'admin-contestant-detach');
    expect(target.querySelector('[data-testid="admin-contestant-detach"]')).toBeNull();
    const prompt = target.querySelector('[data-testid="admin-contestant-detach-prompt"]');
    expect(prompt?.textContent).toContain('adminApp.contestants.dialogs.detach.body');
    expect(prompt?.textContent).toContain('anna@example.org');
    expect(prompt?.textContent).toContain('Anna Aalto');
    expect(requestSubmit).not.toHaveBeenCalled();

    press(target, 'admin-contestant-detach-confirm');
    await vi.waitFor(() => expect(requestSubmit).toHaveBeenCalledOnce());
    expect((requestSubmit.mock.contexts[0] as HTMLFormElement).getAttribute('action')).toBe('?/detach');
    requestSubmit.mockRestore();
  });

  it('changes the address only once the prompt naming the current address is confirmed', async () => {
    const requestSubmit = vi.spyOn(HTMLFormElement.prototype, 'requestSubmit').mockImplementation(() => undefined);
    const target = render(account());
    const input = target.querySelector<HTMLInputElement>('[data-testid="admin-contestant-change-address-input"]')!;
    input.value = 'new@example.org';
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    input.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(true);
    expect(input.form?.querySelector('button')).toBeNull();

    press(target, 'admin-contestant-change-address');
    const prompt = target.querySelector('[data-testid="admin-contestant-change-address-prompt"]');
    expect(prompt?.textContent).toContain('adminApp.contestants.dialogs.changeAddress.title');
    expect(prompt?.textContent).toContain('anna@example.org');
    expect(prompt?.textContent).toContain('adminApp.contestants.dialogs.changeAddress.body');
    expect(requestSubmit).not.toHaveBeenCalled();

    press(target, 'admin-contestant-change-address-cancel');
    expect(requestSubmit).not.toHaveBeenCalled();

    press(target, 'admin-contestant-change-address');
    press(target, 'admin-contestant-change-address-confirm');
    await vi.waitFor(() => expect(requestSubmit).toHaveBeenCalledOnce());
    expect(requestSubmit.mock.contexts[0]).toBe(input.form);
    expect(input.form?.getAttribute('action')).toBe('?/changeAddress');
    requestSubmit.mockRestore();
  });

  it('does not post a change to an invalid address when the prompt is confirmed', async () => {
    const requestSubmit = vi.spyOn(HTMLFormElement.prototype, 'requestSubmit').mockImplementation(() => undefined);
    const target = render(account());
    press(target, 'admin-contestant-change-address');
    press(target, 'admin-contestant-change-address-confirm');
    await vi.waitFor(() =>
      expect(target.querySelector('[data-testid="admin-contestant-change-address-prompt"]')).toBeNull()
    );
    expect(requestSubmit).not.toHaveBeenCalled();
    requestSubmit.mockRestore();
  });

  it('shows a privileged account without the controls that would change it', () => {
    const target = render(account({ privileged: true, masked_identifier: '123***89' }));
    expect(target.textContent).toContain('adminApp.contestants.account.privileged');
    for (const control of ['reveal', 'change-address', 'send-reset', 'copy-reset', 'send-link', 'copy-link', 'detach'])
      expect(target.querySelector(`[data-testid="admin-contestant-${control}"]`), control).toBeNull();
  });
});
