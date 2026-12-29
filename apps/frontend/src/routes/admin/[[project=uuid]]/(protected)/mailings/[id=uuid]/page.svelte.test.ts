/**
 * The page of one mass mail: its live region, which outlives the form and says each save and the state of a mail that was started, and a delete of a draft that was sent meanwhile.
 */
import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type { Component } from 'svelte';
import type { MailingDetails } from '#lib/api/adminWriter.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const mocks = vi.hoisted(() => ({
  runCommand: vi.fn(),
  refreshAll: vi.fn(async () => undefined),
  focusNavigationTarget: vi.fn()
}));
const context = {
  t,
  locale: 'en',
  getRoute: { current: () => '/route' },
  track: vi.fn(),
  commands: fakeAdminCommands(mocks.runCommand)
};

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, darkMode: false }) }));
vi.mock('#layouts/main/index.ts', () => ({
  MainContent: (anchor: Comment, props: { children?: (anchor: unknown) => void }) => props.children?.(anchor)
}));
vi.mock('#lib/admin/utils/localeNames.ts', () => ({
  projectLocales: () => ['en'],
  localeNames: () => ({ en: 'English' }),
  localeName: (code: string) => code
}));
vi.mock('#lib/utils/focusNavigationTarget.ts', () => ({ focusNavigationTarget: mocks.focusNavigationTarget }));
vi.mock('$app/navigation', () => ({
  beforeNavigate: vi.fn(),
  goto: vi.fn(),
  invalidate: async () => undefined,
  refreshAll: mocks.refreshAll
}));

const Page = (await import('./+page.svelte')).default;

const DRAFT: MailingDetails = {
  id: 'm',
  kind: 'message',
  entity_type: 'candidate',
  status: 'draft',
  subject: {},
  created_at: '2026-01-01T10:00:00Z',
  updated_at: '2026-01-01T10:00:00Z',
  started_at: null,
  finished_at: null,
  author: null,
  stalled: false,
  counts: {},
  templates: {},
  group: { count: 2 },
  problems: []
};
const SAVED = 'adminApp.collections.editor.saved';

let restoreDialogs: () => void;
let mounted: ReturnType<typeof mount> | undefined;
beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});
afterAll(() => restoreDialogs());
beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  if (mounted) unmount(mounted);
  mounted = undefined;
  document.body.replaceChildren();
});

function render(initial = dataOf()) {
  // Raw, as a page's data is: the form clones the texts, which a proxy does not allow.
  let data = $state.raw(initial);
  let form = $state.raw<unknown>(null);
  const props = {
    get data() {
      return data;
    },
    set data(next) {
      data = next;
    },
    get form() {
      return form;
    },
    set form(next) {
      form = next;
    }
  };
  mounted = mount(Page as Component<never>, { target: document.body, props: props as never });
  flushSync();
  return props;
}

function dataOf(changes: Partial<MailingDetails> = {}, { paused = false, projectStatus = 'active' } = {}) {
  return { mail: { mailing: { ...DRAFT, ...changes }, search: null, paused }, projectStatus };
}

function byTestId(testId: string): HTMLElement {
  return document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!;
}

/** Wait until the live region holds a text, which it takes a delay to be given. */
async function announced(text: string): Promise<void> {
  await vi.waitFor(() => expect(byTestId('admin-mailing-announcer').textContent?.trim()).toBe(text), {
    timeout: 3 * ANNOUNCEMENT_DELAY_MS
  });
}

describe('the mass mail page', () => {
  it('announces every save, and the state of the mail once it is started, in one region', async () => {
    const props = render();
    const announcer = byTestId('admin-mailing-announcer');
    props.form = { type: 'saved' };
    flushSync();
    await announced(SAVED);
    props.form = { type: 'saved' };
    flushSync();
    expect(announcer.textContent?.trim()).toBe('');
    await announced(SAVED);
    props.data = dataOf({ status: 'sending' });
    flushSync();
    await announced('adminApp.mailings.statuses.sending');
    expect(byTestId('admin-mailing-announcer')).toBe(announcer);
    expect(byTestId('admin-mailing-state').hasAttribute('role')).toBe(false);
  });

  it('announces a mail the project keeps from being sent as standing still, on load and when a poll brings it', async () => {
    const props = render(dataOf({ status: 'sending' }, { paused: true }));
    await announced('adminApp.mailings.progress.paused');
    props.data = dataOf({ status: 'sending' });
    flushSync();
    await announced('adminApp.mailings.statuses.sending');
    props.data = dataOf({ status: 'sending' }, { paused: true });
    flushSync();
    await announced('adminApp.mailings.progress.paused');
  });

  it.each([
    ['active', false],
    ['suspended', true],
    ['archived', true]
  ])('says of a draft in a project that is %s that it cannot be sent: %s', (projectStatus, inactive) => {
    mocks.runCommand.mockReturnValue(new Promise(() => undefined));
    const templates = { en: { subject: 'Hi', body: 'Text' } };
    render(dataOf({ templates }, { projectStatus }));
    expect(byTestId('admin-mailing-blocked').textContent?.includes('send.inactive')).toBe(inactive);
  });

  it('shows the mail when the draft to delete was sent meanwhile, and moves focus to the page', async () => {
    const props = render();
    mocks.runCommand.mockResolvedValue({ type: 'failure', status: 409, data: { type: 'changed' } });
    mocks.refreshAll.mockImplementationOnce(async () => {
      props.data = dataOf({ status: 'sent' });
    });
    byTestId('admin-mailing-delete').click();
    flushSync();
    byTestId('admin-mailing-delete-confirm').click();
    await vi.waitFor(() => expect(mocks.focusNavigationTarget).toHaveBeenCalledTimes(1));
    expect(mocks.runCommand).toHaveBeenCalledWith('deleteMailing', { id: 'm' });
    expect(byTestId('admin-mailing-state').textContent).toContain('statuses.sent');
  });
});
