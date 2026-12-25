/**
 * The contestant page mounted for real: focus on the issued code after a reissue that made one, and where each outcome goes. Every outcome is announced from one always-mounted live region that survives a reload of the contestant's data; a fields save's outcome is shown above the fields' Save, every other outcome in the dismissible banner at the top of the page.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import type { ContestantAccountDetail, ContestantInvitationDetail } from '@openvaa/app-shared';
import type { Component } from 'svelte';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const context = {
  t,
  track: vi.fn(),
  getRoute: { current: () => '/admin/contestants' },
  get locale() {
    return 'en';
  }
};

const mocks = vi.hoisted(() => ({
  /** The enhance callback of each enhanced form, and the form. */
  enhanced: [] as Array<{ form: HTMLFormElement; submit: (input: unknown) => unknown }>
}));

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
vi.mock('#layouts/main/index.ts', () => ({
  MainContent: (
    anchor: unknown,
    props: { heading?: (anchor: unknown) => void; children?: (anchor: unknown) => void }
  ) => {
    props.heading?.(anchor);
    props.children?.(anchor);
  }
}));
vi.mock('$app/navigation', () => ({ afterNavigate: vi.fn(), refreshAll: vi.fn(async () => undefined) }));
vi.mock('$app/forms', () => ({
  applyAction: vi.fn(),
  deserialize: (text: string) => JSON.parse(text),
  enhance: (form: HTMLFormElement, submit: (input: unknown) => unknown) => {
    mocks.enhanced.push({ form, submit });
    return { destroy: () => undefined };
  }
}));

const Page = (await import('./+page.svelte')).default;

const INVITATION_ID = '00000000-0000-4000-8000-0000000000b1';

let restoreDialogs: () => void;
let teardown: Array<() => void> = [];

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  mocks.enhanced.length = 0;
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
    nominations: [],
    mayConfirm: false,
    contestantAppOrigin: '' as string | null
  };
}

/** Mount the page with reactive props, so a test can reload its data. */
function render(): { target: HTMLElement; props: { data: ReturnType<typeof pageData> } } {
  const props = $state({ data: pageData() });
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(Page as Component<never>, { target, props: props as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return { target, props };
}

type Callback = (input: { result: unknown; update: () => Promise<void> }) => Promise<void>;

/** Submit the enhanced form of an action and answer it with `result`, running `reload` as the data reload. */
async function answer(action: string, result: unknown, reload: () => void = () => undefined): Promise<void> {
  const form = mocks.enhanced.findLast(({ form }) => form.getAttribute('action') === `?/${action}`);
  expect(form, action).toBeDefined();
  const callback = (await form!.submit({ action: new URL(`http://localhost/?/${action}`) })) as Callback;
  await callback({
    result,
    update: async () => {
      reload();
      flushSync();
    }
  });
  await tick();
  flushSync();
}

function byTestId(target: HTMLElement, testId: string): HTMLElement | null {
  return target.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

describe('the contestant page', () => {
  it('moves focus to the issued code once a reissue that made one has reloaded the page', async () => {
    const { target } = render();
    const reissue = mocks.enhanced.find(({ form }) => form.getAttribute('action') === '?/replaceInvitation');
    expect(reissue).toBeDefined();

    const callback = (await reissue!.submit({ action: new URL('http://localhost/?/replaceInvitation') })) as (input: {
      result: unknown;
      update: () => Promise<void>;
    }) => Promise<void>;
    await callback({
      result: { type: 'success', status: 200, data: { type: 'done', notice: 'invitationReplaced', code: 'ABCD-1234' } },
      update: async () => undefined
    });
    await tick();
    flushSync();

    const field = target.querySelector<HTMLInputElement>('[data-testid="admin-contestant-issued-code-value"]');
    expect(field?.value).toBe('ABCD-1234');
    expect(document.activeElement).toBe(field);
  });

  it.each([
    ['sendLink', 'linkSent', 'adminContestants_linkMade', { mail: 'sign-in', action: 'send' }],
    ['sendLink', 'resetSent', 'adminContestants_linkMade', { mail: 'recovery', action: 'send' }],
    ['createCode', 'codeCreated', 'adminContestants_codesCreated', { created: 1 }]
  ])('sends the event of %s once it answers %s, and none for a refusal', async (action, notice, event, attributes) => {
    context.track.mockClear();
    render();
    const { submit } = mocks.enhanced.at(-1)!;
    const callback = (await submit({ action: new URL(`http://localhost/?/${action}`) })) as Callback;
    const update = vi.fn(async () => undefined);
    await callback({ result: { type: 'failure', status: 422, data: { type: 'refused', reason: 'mode' } }, update });
    expect(context.track).not.toHaveBeenCalled();
    await callback({ result: { type: 'success', status: 200, data: { type: 'done', notice } }, update });
    expect(context.track.mock.calls).toEqual([[event, { entityType: 'candidate', ...attributes }]]);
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
      await answer('saveFields', { type: 'failure', status: 400, data: { type: 'invalid' } });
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
        data: { type: 'done', notice: 'invitationReplaced' }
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
  const LINKS = ['admin-contestant-edit-nominations', 'admin-contestant-open-in-contestant-app'];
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
      expect(button.getAttribute('aria-describedby')).toContain(REASON);
    }
  });

  it('come with buttons that send or copy a link, disabled for the same reason when the project has no address', () => {
    const buttons = [
      'admin-contestant-send-reset',
      'admin-contestant-copy-reset',
      'admin-contestant-send-link',
      'admin-contestant-copy-link',
      'admin-contestant-invitation-send-link',
      'admin-contestant-invitation-copy-link'
    ];
    const { target, props } = render();
    const data = pageData();
    data.contestant.summary.accounts = [
      {
        user_id: '00000000-0000-4000-8000-0000000000a1',
        email: 'anna@example.com',
        email_confirmed: true,
        password_set: true,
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
    props.data = data;
    flushSync();
    for (const id of buttons) expect(byTestId(target, id)!.getAttribute('aria-disabled'), id).toBeNull();

    props.data = { ...data, contestantAppOrigin: null };
    flushSync();
    for (const id of buttons) {
      const button = byTestId(target, id)!;
      expect(button.getAttribute('aria-disabled'), id).toBe('true');
      expect(button.getAttribute('aria-describedby'), id).toContain(REASON);
    }
  });
});
