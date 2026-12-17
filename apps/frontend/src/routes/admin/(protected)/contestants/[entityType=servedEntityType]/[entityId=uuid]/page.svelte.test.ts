/**
 * The contestant page's reissue of a code invitation, mounted for real: once the reissue's answer carries a registration code and the page's data is reloaded, focus is on the field that shows the code.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import type { Component } from 'svelte';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const context = {
  t,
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
  MainContent: (anchor: unknown, props: { children?: (anchor: unknown) => void }) => props.children?.(anchor)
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

function render(): HTMLElement {
  const data = {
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
        version: '2026-12-01T10:00:00.123456+00:00'
      },
      summary: {
        accounts: [],
        invitations: [
          {
            id: INVITATION_ID,
            kind: 'code',
            email: null,
            state: 'open',
            created_at: '2026-11-30T10:00:00.000Z',
            expires_at: null
          }
        ],
        history: []
      }
    },
    nominations: [],
    mayConfirm: false
  };
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(Page as Component<never>, { target, props: { data } as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return target;
}

describe('the contestant page', () => {
  it('moves focus to the issued code once a reissue that made one has reloaded the page', async () => {
    const target = render();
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
});
