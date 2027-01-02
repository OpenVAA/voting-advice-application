/**
 * `AccountSummary.svelte`: one account of a contestant, with every field of its support summary and the controls an admin uses on it.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type { ContestantAccountDetail } from '@openvaa/app-shared';
import type { CommandFormOptions } from '#lib/commands/index.ts';
import type { ContestantAnnouncement, ContestantWrite } from '../contestantWrite.type';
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

const runCommand = vi.fn();
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    commands: fakeAdminCommands((name, payload) => runCommand(name, payload)),
    t,
    track: vi.fn(),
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
const CONTESTANT = { type: 'candidate', id: '00000000-0000-4000-8000-0000000000c1' } as const;

/** What the forms announced of the writes that landed. */
let announced: Array<ContestantAnnouncement | undefined> = [];

/** Sends each form's Command and keeps what the form announces of a write that landed. */
function send<TSuccess, TFailure>(
  _write: ContestantWrite,
  run: CommandFormOptions<TSuccess, TFailure>['run'],
  onDone?: (data: TSuccess) => ContestantAnnouncement | undefined
): CommandFormOptions<TSuccess, TFailure> {
  return {
    run,
    submit:
      () =>
      ({ result }) => {
        if (result.type === 'success') announced.push(onDone?.(result.data));
      }
  };
}

function account(overrides: Partial<ContestantAccountDetail> = {}): ContestantAccountDetail {
  return {
    user_id: USER,
    email: 'anna@example.org',
    email_confirmed: true,
    password_set: true,
    second_factor_enrolled: false,
    second_factor_removable: false,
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
  runCommand.mockReset();
  announced = [];
  ui.locale = 'en';
});

function render(
  detail: ContestantAccountDetail,
  revealed?: AccountSummaryProps['revealed'],
  mayRemoveSecondFactor = true
): HTMLElement {
  target = document.body.appendChild(document.createElement('div'));
  component = mount(AccountSummary, {
    target,
    props: {
      contestant: CONTESTANT,
      account: detail,
      contestantName: 'Anna Aalto',
      revealed,
      mayRemoveSecondFactor,
      send
    }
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
        second_factor_enrolled: false,
        second_factor_removable: false,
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
    for (const control of ['reveal', 'send-reset', 'send-link']) press(target, `admin-contestant-${control}`);
    expect(runCommand.mock.calls).toEqual([
      ['revealIdentifier', { contestant: CONTESTANT, userId: USER }],
      ['sendLink', { contestant: CONTESTANT, target: { userId: USER, mail: 'recovery' } }],
      ['sendLink', { contestant: CONTESTANT, target: { userId: USER, mail: 'sign-in' } }]
    ]);
  });

  it('names the person and the contestant in the detach prompt, in place of the button, and detaches only on Confirm', async () => {
    const target = render(account());
    expect(document.querySelector('[data-testid="admin-contestant-detach-body"]')).toBeNull();
    press(target, 'admin-contestant-detach');
    expect(target.querySelector('[data-testid="admin-contestant-detach"]')).toBeNull();
    const prompt = target.querySelector('[data-testid="admin-contestant-detach-prompt"]');
    expect(prompt?.textContent).toContain('adminApp.contestants.dialogs.detach.body');
    expect(prompt?.textContent).toContain('anna@example.org');
    expect(prompt?.textContent).toContain('Anna Aalto');
    expect(runCommand).not.toHaveBeenCalled();

    press(target, 'admin-contestant-detach-confirm');
    await vi.waitFor(() =>
      expect(runCommand).toHaveBeenCalledExactlyOnceWith('detachAccount', { contestant: CONTESTANT, userId: USER })
    );
  });

  it('says whether the account has two-step sign-in, and offers to remove it only when it has', async () => {
    const without = render(account());
    expect(field(without, 'second-factor')).toBe('adminApp.contestants.account.secondFactorNotSet');
    expect(without.querySelector('[data-testid="admin-contestant-remove-second-factor"]')).toBeNull();

    const target = render(account({ second_factor_enrolled: true, second_factor_removable: true }));
    expect(field(target, 'second-factor')).toBe('adminApp.contestants.account.secondFactorSet');
    press(target, 'admin-contestant-remove-second-factor');
    const prompt = target.querySelector('[data-testid="admin-contestant-remove-second-factor-prompt"]');
    expect(prompt?.textContent).toContain('anna@example.org');
    expect(runCommand).not.toHaveBeenCalled();

    press(target, 'admin-contestant-remove-second-factor-confirm');
    await vi.waitFor(() =>
      expect(runCommand).toHaveBeenCalledExactlyOnceWith('removeAccountSecondFactor', {
        contestant: CONTESTANT,
        userId: USER
      })
    );
  });

  it('says that an account has two-step sign-in, without offering to remove it, to an admin who may not', () => {
    const target = render(account({ second_factor_enrolled: true, second_factor_removable: true }), undefined, false);
    expect(field(target, 'second-factor')).toBe('adminApp.contestants.account.secondFactorSet');
    expect(target.querySelector('[data-testid="admin-contestant-remove-second-factor"]')).toBeNull();
    expect(target.querySelector('[data-testid="admin-contestant-detach"]')).not.toBeNull();
  });

  it('offers a privileged account the removal alone when the database allows it, saying that it applies in the other project too', () => {
    const target = render(account({ privileged: true, second_factor_enrolled: true, second_factor_removable: true }));
    expect(field(target, 'privileged')).toBe('adminApp.contestants.account.privilegedElsewhere');
    expect(target.querySelector('[data-testid="admin-contestant-detach"]')).toBeNull();
    press(target, 'admin-contestant-remove-second-factor');
    expect(target.querySelector('[data-testid="admin-contestant-remove-second-factor-body"]')?.textContent).toContain(
      'adminApp.contestants.dialogs.removeSecondFactor.otherProject'
    );
  });

  it('offers a privileged account with a factor no removal when the database refuses it', () => {
    const target = render(account({ privileged: true, second_factor_enrolled: true }));
    expect(field(target, 'privileged')).toBe('adminApp.contestants.account.privileged');
    expect(target.querySelector('[data-testid="admin-contestant-remove-second-factor"]')).toBeNull();
  });

  it.each([
    [true, 'dialogs.removeSecondFactor.body', 'notices.secondFactorRemoved'],
    [false, 'dialogs.removeSecondFactor.bodyNoAddress', 'notices.secondFactorRemovedNoAddress']
  ])(
    'with the address confirmed: %s, removing two-step sign-in asks with %s and announces %s',
    async (confirmed, body, notice) => {
      runCommand.mockResolvedValueOnce({ type: 'success', status: 200, data: { type: 'done' } });
      const target = render(
        account({ second_factor_enrolled: true, second_factor_removable: true, email_confirmed: confirmed })
      );
      press(target, 'admin-contestant-remove-second-factor');
      expect(
        target.querySelector('[data-testid="admin-contestant-remove-second-factor-body"]')?.textContent?.trim()
      ).toBe(`adminApp.contestants.${body}{"person":"anna@example.org"}`);
      press(target, 'admin-contestant-remove-second-factor-confirm');
      await vi.waitFor(() => expect(announced).toEqual([{ key: `adminApp.contestants.${notice}` }]));
    }
  );

  it('changes the address only once the prompt naming the current address is confirmed', async () => {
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
    expect(runCommand).not.toHaveBeenCalled();

    press(target, 'admin-contestant-change-address-cancel');
    expect(runCommand).not.toHaveBeenCalled();

    press(target, 'admin-contestant-change-address');
    press(target, 'admin-contestant-change-address-confirm');
    await vi.waitFor(() =>
      expect(runCommand).toHaveBeenCalledExactlyOnceWith('changeAccountEmail', {
        contestant: CONTESTANT,
        userId: USER,
        email: 'new@example.org'
      })
    );
  });

  it('does not send a change to an invalid address when the prompt is confirmed', async () => {
    const target = render(account());
    press(target, 'admin-contestant-change-address');
    press(target, 'admin-contestant-change-address-confirm');
    await vi.waitFor(() =>
      expect(target.querySelector('[data-testid="admin-contestant-change-address-prompt"]')).toBeNull()
    );
    expect(runCommand).not.toHaveBeenCalled();
  });

  it('shows a privileged account without the controls that would change it', () => {
    const target = render(account({ privileged: true, masked_identifier: '123***89' }));
    expect(target.textContent).toContain('adminApp.contestants.account.privileged');
    for (const control of ['reveal', 'change-address', 'send-reset', 'copy-reset', 'send-link', 'copy-link', 'detach'])
      expect(target.querySelector(`[data-testid="admin-contestant-${control}"]`), control).toBeNull();
  });
});
