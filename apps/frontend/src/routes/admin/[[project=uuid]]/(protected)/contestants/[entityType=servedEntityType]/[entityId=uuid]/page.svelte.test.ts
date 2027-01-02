/**
 * The contestant page mounted for real: focus on the issued code after a reissue that made one and on the accounts' heading after a second sign-in step is removed, who is offered that removal, and where each outcome goes. Every outcome is announced from one always-mounted live region that survives a reload of the contestant's data; a fields save's outcome is shown above the fields' Save, every other outcome in the dismissible banner at the top of the page.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { chooseAction, mockLayout, openActions, press } from '#lib/admin/components/popup/popup.testUtils.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type {
  ContestantAccountDetail,
  ContestantInvitationDetail,
  GrantPermission,
  NominationPanelElement
} from '@openvaa/app-shared';
import type { Component } from 'svelte';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const runCommand = vi.fn();

const context = {
  t,
  commands: fakeAdminCommands(runCommand),
  locales: ['en'],
  appSettings: { contestantApp: { servedEntityTypes: { candidate: { registrationModes: ['email', 'code'] } } } },
  track: vi.fn(),
  getRoute: { current: () => '/admin/contestants' },
  get locale() {
    return 'en';
  }
};

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t,
    locale: 'en',
    locales: ['en'],
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({ setRouteTitle: () => undefined })
}));
const refreshAll = vi.hoisted(() => vi.fn(async (): Promise<void> => undefined));
vi.mock('$app/navigation', () => ({ afterNavigate: vi.fn(), refreshAll }));

const Page = (await import('./+page.svelte')).default;

const INVITATION_ID = '00000000-0000-4000-8000-0000000000b1';

let restoreDialogs: () => void;
let teardown: Array<() => void> = [];

beforeAll(() => {
  mockLayout();
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  runCommand.mockReset();
  refreshAll.mockReset();
});

const NEXT_VERSION = '2026-12-01T10:05:00.654321+00:00';

function pageData(version = '2026-12-01T10:00:00.123456+00:00') {
  return {
    contestant: {
      type: 'candidate',
      entity: {
        entityType: 'candidate',
        id: '00000000-0000-4000-8000-000000000001',
        firstName: 'Anna',
        lastName: 'Aalto',
        shortName: null,
        image: null,
        imageUrl: null,
        confirmed: false,
        externalId: null,
        version
      },
      summary: {
        accounts: [] as Array<ContestantAccountDetail>,
        invitations: [
          {
            id: INVITATION_ID,
            kind: 'code',
            email: null,
            state: 'open',
            created_at: '2026-11-30T10:00:00.000Z',
            expires_at: null
          }
        ] as Array<ContestantInvitationDetail>,
        history: []
      }
    },
    nominations: [] as Array<NominationPanelElement>,
    mayConfirm: false,
    contestantAppOrigin: '' as string | null,
    permissions: null as ReadonlyArray<GrantPermission> | null
  };
}

/** The page's data with an account and an invitation that a link can be mailed to. */
function dataWithMails() {
  const data = pageData();
  data.contestant.summary.accounts = [
    {
      user_id: '00000000-0000-4000-8000-0000000000a1',
      email: 'anna@example.com',
      email_confirmed: true,
      password_set: true,
      second_factor_enrolled: false,
      second_factor_removable: false,
      sign_in_method: 'email',
      last_sign_in_at: null,
      preferred_locale: null,
      masked_identifier: null,
      privileged: false
    }
  ];
  data.contestant.summary.invitations = [
    {
      id: INVITATION_ID,
      kind: 'email',
      email: 'new@example.com',
      state: 'open',
      created_at: '2026-11-30T10:00:00.000Z',
      expires_at: null
    }
  ];
  return data;
}

/** Mount the page with reactive props, so a test can reload its data. */
function render(): { target: HTMLElement; props: { data: ReturnType<typeof pageData> } } {
  const props = $state({ data: pageData(), params: { entityType: 'candidate', entityId: 'x' } });
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(Page as Component<never>, { target, props: props as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return { target, props };
}

/** The writes made from the menu of a row: the menu, the action and, where the action opens a dialog, the button that sends it. */
const ROW_WRITES = {
  replaceInvitation: {
    menu: 'admin-contestant-invitation-actions',
    action: 'admin-contestant-replace-invitation',
    confirm: 'admin-contestant-replace-invitation-confirm'
  },
  sendSignInLink: {
    menu: 'admin-contestant-invitation-actions',
    action: 'admin-contestant-invitation-send-link',
    confirm: undefined
  },
  saveSymbol: {
    menu: 'admin-contestant-nomination-actions',
    action: 'admin-contestant-nomination-symbol-open',
    confirm: 'admin-contestant-nomination-symbol-save'
  }
};

/** What finds the form of each other write that a test makes. */
const FORMS = {
  saveFields: '[data-testid="admin-contestant-fields-form"]',
  createCode: 'form:has([data-testid="admin-contestant-create-code"])',
  sendResetLink: 'form:has([data-testid="admin-contestant-send-reset"])',
  changeEmail: 'form:has([data-testid="admin-contestant-change-address-input"])',
  reveal: 'form:has([data-testid="admin-contestant-reveal"])'
};

/** Make a write whose Command answers `result`, running `reload` as the data reload. */
async function answer(
  write: keyof typeof FORMS | keyof typeof ROW_WRITES,
  result: unknown,
  reload: () => void = () => undefined
): Promise<void> {
  runCommand.mockResolvedValueOnce(result);
  refreshAll.mockImplementationOnce(async () => reload());
  if (write in ROW_WRITES) {
    const { menu, action, confirm } = ROW_WRITES[write as keyof typeof ROW_WRITES];
    await chooseAction(byTestId(document.body, menu)!, action);
    if (confirm) byTestId(document.body, confirm)!.click();
  } else {
    const form = document.querySelector(FORMS[write as keyof typeof FORMS])!;
    form.dispatchEvent(new SubmitEvent('submit', { cancelable: true, bubbles: true }));
  }
  for (let i = 0; i < 10; i++) await tick();
  flushSync();
}

function byTestId(target: HTMLElement, testId: string): HTMLElement | null {
  return target.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

describe('the contestant page', () => {
  it('moves focus to the issued code once a reissue that made one has reloaded the page', async () => {
    const { target } = render();
    await answer('replaceInvitation', {
      type: 'success',
      status: 200,
      data: { type: 'done', code: 'ABCD-1234' }
    });

    const field = target.querySelector<HTMLInputElement>('[data-testid="admin-contestant-issued-code-value"]');
    expect(field?.value).toBe('ABCD-1234');
    expect(document.activeElement).toBe(field);
  });

  it('moves focus to the heading of the accounts once a second sign-in step is removed and its control is gone', async () => {
    const { target, props } = render();
    const data = dataWithMails();
    data.contestant.summary.accounts[0].second_factor_enrolled = true;
    data.contestant.summary.accounts[0].second_factor_removable = true;
    props.data = data;
    flushSync();
    byTestId(target, 'admin-contestant-remove-second-factor')!.click();
    flushSync();
    runCommand.mockResolvedValueOnce({ type: 'success', status: 200, data: { type: 'done' } });
    refreshAll.mockImplementationOnce(async () => {
      props.data = dataWithMails();
    });
    byTestId(target, 'admin-contestant-remove-second-factor-confirm')!.click();

    const heading = byTestId(target, 'admin-contestant-accounts')!.querySelector('h2');
    await vi.waitFor(() => expect(document.activeElement).toBe(heading));
    flushSync();
    expect(byTestId(target, 'admin-contestant-remove-second-factor-prompt')).toBeNull();
    expect(byTestId(target, 'admin-contestant-remove-second-factor')).toBeNull();
    expect(byTestId(target, 'admin-contestant-announcer')!.textContent?.trim()).toBe(
      'adminApp.contestants.notices.secondFactorRemoved'
    );
  });

  it.each([
    ['could not be read', true, null],
    ['include managing editors', true, ['project.manage_editors']],
    ['lack managing editors', false, ['project.edit_entities']]
  ] as const)('with permissions that %s, offers to remove a second sign-in step: %s', (_case, offered, permissions) => {
    const { target, props } = render();
    const data = dataWithMails();
    data.contestant.summary.accounts[0].second_factor_enrolled = true;
    data.contestant.summary.accounts[0].second_factor_removable = true;
    props.data = { ...data, permissions };
    flushSync();
    expect(byTestId(target, 'admin-contestant-remove-second-factor') !== null).toBe(offered);
  });

  it.each([
    [
      'sendSignInLink',
      { type: 'done', mail: 'sign-in' },
      'adminContestants_linkMade',
      { mail: 'sign-in', action: 'send' }
    ],
    [
      'sendResetLink',
      { type: 'done', mail: 'recovery' },
      'adminContestants_linkMade',
      { mail: 'recovery', action: 'send' }
    ],
    ['createCode', { type: 'codes', codes: [{ code: 'ABCD-1234' }] }, 'adminContestants_codesCreated', { created: 1 }]
  ] as const)('sends the event of %s once it lands, and none for a refusal', async (write, data, event, attributes) => {
    context.track.mockClear();
    const { props } = render();
    props.data = dataWithMails();
    flushSync();
    await answer(write, { type: 'failure', status: 422, data: { type: 'refused', reason: 'mode' } });
    expect(context.track).not.toHaveBeenCalled();
    await answer(write, { type: 'success', status: 200, data });
    expect(context.track.mock.calls).toEqual([[event, { entityType: 'candidate', ...attributes }]]);
  });

  describe('the answers that decide what is said', () => {
    const NOMINATION: NominationPanelElement = {
      id: 'n-1',
      election_id: 'e-1',
      election_name: { en: 'Parliament' },
      constituency_id: 'c-1',
      constituency_name: { en: 'Helsinki' },
      election_round: null,
      election_symbol: '12',
      confirmed: false,
      custom_data: null,
      updated_at: NEXT_VERSION,
      writable: true,
      parent: null,
      parent_status: 'none',
      parent_nomination_id: null,
      parent_confirmed: null,
      parent_required: false,
      listed_under: 0,
      confirmed_under: 0
    };

    function renderAll(): HTMLElement {
      const { target, props } = render();
      const data = dataWithMails();
      data.contestant.summary.accounts[0].masked_identifier = '123***89';
      props.data = { ...data, nominations: [NOMINATION], mayConfirm: true };
      flushSync();
      return target;
    }

    it.each([
      ['changeEmail', { type: 'done', noticeFailed: false, auditFailed: false }, 'notices.addressChanged'],
      ['changeEmail', { type: 'done', noticeFailed: true, auditFailed: false }, 'notices.addressChangedNoticeFailed'],
      ['changeEmail', { type: 'done', noticeFailed: true, auditFailed: true }, 'notices.addressChangedAuditFailed'],
      ['sendResetLink', { type: 'done', mail: 'recovery' }, 'notices.resetSent'],
      ['saveSymbol', { type: 'done' }, 'nominations.notices.symbolSaved'],
      ['saveSymbol', { type: 'partial', done: 1, total: 2 }, 'nominations.partial{"done":"1","total":"2"}']
    ] as const)('announce %s answered with %j as %s', async (write, data, said) => {
      const target = renderAll();
      await answer(write, { type: 'success', status: 200, data });
      expect(refreshAll).toHaveBeenCalledOnce();
      expect(byTestId(target, 'admin-contestant-announcer')!.textContent?.trim()).toBe(`adminApp.contestants.${said}`);
    });

    it('show a revealed identifier in its account, and announce nothing', async () => {
      const target = renderAll();
      const data = { type: 'revealed', userId: 'u', value: '123456-789', personal_identifiers: {} };
      await answer('reveal', { type: 'success', status: 200, data });
      expect(byTestId(target, 'admin-contestant-account-identifier')!.textContent).toBe('123456-789');
      expect(byTestId(target, 'admin-contestant-reveal')).toBeNull();
      expect(byTestId(target, 'admin-contestant-announcer')!.textContent?.trim()).toBe('');
    });

    it('refuse a code that was not made, leaving the page as it is and sending no event', async () => {
      context.track.mockClear();
      const target = renderAll();
      await answer('createCode', { type: 'success', status: 200, data: { type: 'codes', codes: [{ code: null }] } });
      expect(byTestId(target, 'admin-contestant-announcer')!.textContent).toContain('adminApp.contestants.refusals.');
      expect(byTestId(target, 'admin-contestant-issued-code')).toBeNull();
      expect(refreshAll).not.toHaveBeenCalled();
      expect(context.track).not.toHaveBeenCalled();
    });
  });

  describe('outcomes', () => {
    it('announces a fields save from a live region that is the same element after the reload, and shows it above Save, not at the top', async () => {
      const { target, props } = render();
      const announcer = byTestId(target, 'admin-contestant-announcer')!;
      expect(announcer).not.toBeNull();
      expect(announcer.getAttribute('role')).toBe('status');
      expect(announcer.getAttribute('aria-live')).toBe('polite');
      const formBefore = byTestId(target, 'admin-contestant-fields-form');

      await answer('saveFields', { type: 'success', status: 200, data: { type: 'saved' } }, () => {
        props.data = pageData(NEXT_VERSION);
      });

      expect(byTestId(target, 'admin-contestant-fields-form')).not.toBe(formBefore);
      expect(byTestId(target, 'admin-contestant-announcer')).toBe(announcer);
      expect(announcer.textContent).toContain('adminApp.contestants.notices.saved');
      expect(byTestId(target, 'admin-contestant-fields-status')!.textContent).toContain(
        'adminApp.contestants.notices.saved'
      );
      expect(byTestId(target, 'admin-contestant-status')!.textContent?.trim()).toBe('');
    });

    it('shows a fields refusal above Save', async () => {
      const { target } = render();
      await answer('saveFields', { type: 'failure', status: 400, data: { type: 'invalid', errors: [] } });
      expect(byTestId(target, 'admin-contestant-announcer')!.textContent).toContain(
        'adminApp.contestants.refusals.invalid'
      );
      expect(byTestId(target, 'admin-contestant-fields-status')!.textContent).toContain(
        'adminApp.contestants.refusals.invalid'
      );
      expect(byTestId(target, 'admin-contestant-status')!.textContent?.trim()).toBe('');
    });

    it('says a fields save over a newer row once, in the static message above Save, and announces it', async () => {
      const { target } = render();
      await answer('saveFields', { type: 'failure', status: 409, data: { type: 'changed' } });
      expect(byTestId(target, 'admin-contestant-announcer')!.textContent).toContain('adminApp.contestants.changed');
      expect(byTestId(target, 'admin-contestant-fields-changed')!.textContent).toContain(
        'adminApp.contestants.changed'
      );
      expect(byTestId(target, 'admin-contestant-fields-status')!.textContent?.trim()).toBe('');
      expect(byTestId(target, 'admin-contestant-status')!.textContent?.trim()).toBe('');
    });

    it("shows another action's outcome at the top of the page in a dismissible banner that is not a live region", async () => {
      const { target } = render();
      await answer('replaceInvitation', {
        type: 'success',
        status: 200,
        data: { type: 'done' }
      });
      const banner = byTestId(target, 'admin-contestant-status')!;
      expect(banner.textContent).toContain('adminApp.contestants.notices.invitationReplaced');
      expect(banner.getAttribute('role')).toBeNull();
      expect(byTestId(target, 'admin-contestant-announcer')!.textContent).toContain(
        'adminApp.contestants.notices.invitationReplaced'
      );
      expect(byTestId(target, 'admin-contestant-fields-status')!.textContent?.trim()).toBe('');

      byTestId(target, 'admin-contestant-status-dismiss')!.click();
      flushSync();
      expect(banner.textContent?.trim()).toBe('');
    });
  });
});

describe('the links into the Contestant App', () => {
  const LINKS = ['admin-contestant-open-in-contestant-app'];
  const REASON = 'admin-contestant-no-contestant-app';

  it('are prefixed with the origin the load answers, and paths when it is empty', () => {
    const { target, props } = render();
    const paths = LINKS.map((id) => byTestId(target, id)!.getAttribute('href'));
    expect(paths.every((path) => path?.startsWith('/'))).toBe(true);
    props.data = { ...props.data, contestantAppOrigin: 'https://t1.zone.example' };
    flushSync();
    expect(LINKS.map((id) => byTestId(target, id)!.getAttribute('href'))).toEqual(
      paths.map((path) => `https://t1.zone.example${path}`)
    );
    expect(byTestId(target, REASON)).toBeNull();
  });

  it('are disabled, and described by a visible reason, when the project has no address', () => {
    const { target, props } = render();
    props.data = { ...props.data, contestantAppOrigin: null };
    flushSync();
    expect(byTestId(target, REASON)?.textContent).toContain('adminApp.contestants.page.noContestantAppHost');
    for (const id of LINKS) {
      const button = byTestId(target, id)!;
      expect(button.hasAttribute('href')).toBe(false);
      expect(button.getAttribute('aria-disabled')).toBe('true');
      const reason = document.getElementById(button.getAttribute('aria-describedby')!.split(' ')[0]);
      expect(reason?.textContent).toContain('adminApp.contestants.page.noContestantAppHost');
    }
  });

  it('come with controls that send or copy a link, disabled for the same reason when the project has no address', async () => {
    const buttons = [
      'admin-contestant-send-reset',
      'admin-contestant-copy-reset',
      'admin-contestant-send-link',
      'admin-contestant-copy-link'
    ];
    const actions = ['admin-contestant-invitation-send-link', 'admin-contestant-invitation-copy-link'];
    const menu = 'admin-contestant-invitation-actions';
    const { target, props } = render();
    const data = dataWithMails();
    props.data = data;
    flushSync();
    for (const id of buttons) expect(byTestId(target, id)!.getAttribute('aria-disabled'), id).toBeNull();
    await openActions(byTestId(target, menu)!);
    for (const id of actions) expect(byTestId(document.body, id)!.getAttribute('aria-disabled'), id).toBeNull();
    await press('Escape');

    props.data = { ...data, contestantAppOrigin: null };
    flushSync();
    await openActions(byTestId(target, menu)!);
    for (const id of actions) {
      const action = byTestId(document.body, id)!;
      expect(action.getAttribute('aria-disabled'), id).toBe('true');
      expect(action.textContent, id).toContain('adminApp.contestants.page.noContestantAppHost');
    }
    for (const id of buttons) {
      const button = byTestId(target, id)!;
      expect(button.getAttribute('aria-disabled'), id).toBe('true');
      expect(button.getAttribute('aria-describedby'), id).toContain(REASON);
    }
  });
});
