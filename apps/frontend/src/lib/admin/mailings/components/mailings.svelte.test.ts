/**
 * The parts of a mass mail's page: the texts and the variables put in them, the preview, the test and the confirmed sending of a draft, and the progress of one that was started.
 */
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { Mailing, MailingPreview } from '@openvaa/app-shared';
import type { Component } from 'svelte';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const mocks = vi.hoisted(() => ({ postAction: vi.fn(), refreshAll: vi.fn(async () => undefined) }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en', track: vi.fn() }) }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    t,
    locale: 'en',
    getRoute: { current: ({ entityId }: { entityId: string }) => `/contestants/${entityId}` }
  })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false, locale: 'en', locales: ['en'] })
}));
vi.mock('#lib/contexts/layout/index.ts', () => ({ getLayoutContext: () => ({}) }));
vi.mock('#lib/admin/utils/localeNames.ts', () => ({
  projectLocales: () => ['en', 'fi'],
  localeNames: () => ({ en: 'English', fi: 'Finnish' }),
  localeName: (code: string) => code
}));
vi.mock('#lib/admin/utils/postAction.ts', () => ({ postAction: mocks.postAction }));
vi.mock('$app/navigation', () => ({ beforeNavigate: vi.fn(), goto: vi.fn(), refreshAll: mocks.refreshAll }));
vi.mock('$app/forms', () => ({ enhance: () => ({ destroy: () => undefined }) }));

const { MailingForm, MailingProgress, MailingSend } = await import('./index');

const DRAFT: Mailing = {
  id: 'm',
  entity_type: 'candidate',
  status: 'draft',
  subject: { en: 'Hi' },
  created_at: '2026-01-01T10:00:00Z',
  updated_at: '2026-01-01T10:00:00Z',
  started_at: null,
  finished_at: null,
  author: 'admin@example.org',
  stalled: false,
  counts: {},
  templates: { en: { subject: 'Hi', body: 'Dear ' } },
  group: { ids: 2 },
  problems: []
};
const PREVIEW: MailingPreview = {
  updated_at: '2026-01-01T10:00:00+00:00',
  digest: 'd1',
  contestants: 3,
  unreached: 1,
  recipients: 2,
  incomplete: 0,
  without_account: 1,
  locales: { en: 1, fi: 1 },
  limit: 100,
  left: 50,
  problems: [],
  people: [
    { name: 'Ann Oak', email: 'ann@example.org' },
    { name: '', email: 'bo@example.org' }
  ],
  sample: { locale: 'en', subject: 'Hi', text: 'Dear Ann', html: '<p>Dear Ann</p>' }
};

let restoreDialogs: () => void;
let component: ReturnType<typeof mount> | undefined;
beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});
afterAll(() => restoreDialogs());
beforeEach(() => mocks.postAction.mockReset());
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
  mocks.refreshAll.mockClear();
  vi.useRealTimers();
});

async function render<TProps extends Record<string, unknown>>(of: Component<TProps>, props: TProps): Promise<void> {
  component = mount(of, { target: document.body, props });
  flushSync();
  await tick();
  flushSync();
}
function byTestId<TElement extends HTMLElement = HTMLElement>(testId: string): TElement | null {
  return document.querySelector<TElement>(`[data-testid="${testId}"]`);
}
function text(testId: string): string {
  return byTestId(testId)?.textContent ?? '';
}
async function press(testId: string): Promise<void> {
  byTestId(testId)!.click();
  await new Promise((resolve) => setTimeout(resolve));
  flushSync();
}
function previewing(...previews: Array<Partial<MailingPreview>>): void {
  for (const preview of previews)
    mocks.postAction.mockResolvedValueOnce({ type: 'success', data: { preview: { ...PREVIEW, ...preview } } });
}
async function renderSend(): Promise<void> {
  await render(MailingSend, { mailing: DRAFT });
  await vi.waitFor(() => {
    flushSync();
    expect(byTestId('admin-mailing-count')).not.toBeNull();
  });
}

describe('MailingForm', () => {
  it('puts a variable where the cursor is, and offers no sending until the texts are saved', async () => {
    previewing({});
    await render(MailingForm, { mailing: DRAFT, form: null, cancelHref: '/' });
    await expectNoAxeViolations(document.body);
    expect(byTestId('admin-mailing-save-first')).toBeNull();
    const body = byTestId<HTMLTextAreaElement>('admin-mailing-en-body')!;
    body.focus();
    body.setSelectionRange(5, 5);
    await press('admin-mailing-variable-candidate.first_name');
    const posted = JSON.parse(document.querySelector<HTMLInputElement>('input[name="templates"]')!.value);
    expect(posted.en.body).toBe('Dear {{candidate.first_name}}');
    expect(posted.fi).toEqual({ subject: '', body: '' });
    expect(document.activeElement).toBe(body);
    expect(byTestId('admin-mailing-save-first')).not.toBeNull();
    expect(byTestId('admin-mailing-send')).toBeNull();
  });
});

describe('MailingSend', () => {
  it('tells whom the mail goes to and who is left out, and shows a copy', async () => {
    previewing({});
    await renderSend();
    expect(text('admin-mailing-count')).toContain('{"count":2}');
    for (const part of ['languages', 'unreached', 'withoutAccount', 'contestants.candidate'])
      expect(text('admin-mailing-summary')).toContain(part);
    expect(text('admin-mailing-summary')).not.toContain('incomplete');
    expect(text('admin-mailing-sample')).toContain('Dear Ann');
    await expectNoAxeViolations(document.body);
  });

  it('sends what was confirmed, and tells a changed group before it can be confirmed again', async () => {
    previewing({});
    await renderSend();
    mocks.postAction.mockResolvedValueOnce({ type: 'failure', status: 422, data: { reason: 'changed' } });
    previewing({ digest: 'd2', recipients: 1 });
    await press('admin-mailing-send');
    await press('admin-mailing-send-confirm');
    expect(mocks.postAction).toHaveBeenCalledWith('start', { digest: 'd1', updatedAt: PREVIEW.updated_at });
    await vi.waitFor(() => expect(text('admin-mailing-notice')).toContain('"before":2,"now":1'));
    expect(mocks.refreshAll).not.toHaveBeenCalled();
    mocks.postAction.mockResolvedValueOnce({ type: 'success', data: { recipients: 1 } });
    await press('admin-mailing-send');
    expect(text('admin-mailing-send-dialog')).toContain('{"count":1}');
    await press('admin-mailing-send-confirm');
    expect(mocks.postAction).toHaveBeenLastCalledWith('start', { digest: 'd2', updatedAt: PREVIEW.updated_at });
    expect(mocks.refreshAll).toHaveBeenCalled();
  });

  it.each([
    ['notReady', { problems: [{ code: 'needs-account' as const, locale: 'en', variable: 'account.email' }] }],
    ['empty', { recipients: 0 }],
    ['limit', { left: 1 }],
    ['outdated', { updated_at: '2026-01-02T10:00:00Z' }]
  ])('cannot send: %s', async (reason, preview) => {
    previewing(preview);
    await renderSend();
    expect(text('admin-mailing-blocked')).toContain(reason);
    expect(byTestId('admin-mailing-send')!.getAttribute('aria-disabled')).toBe('true');
    if (reason === 'notReady') expect(text('admin-mailing-problems')).toContain('account.email');
  });

  it('mails the copy to the administrator, or says why not', async () => {
    previewing({});
    await renderSend();
    mocks.postAction.mockResolvedValueOnce({ type: 'success', data: { email: 'me@example.org' } });
    await press('admin-mailing-test');
    expect(text('admin-mailing-notice')).toContain('me@example.org');
    expect(text('admin-mailing-limit')).toContain('"left":49');
    mocks.postAction.mockResolvedValueOnce({ type: 'failure', data: { reason: 'limit' } });
    await press('admin-mailing-test');
    expect(text('admin-mailing-notice')).toContain('refusals.limit');
  });
});

describe('MailingProgress', () => {
  const SENDING: Mailing = {
    ...DRAFT,
    status: 'sending',
    started_at: DRAFT.created_at,
    counts: { sent: 6, failed: 1, incomplete: 1, waiting: 2, sending: 1 },
    problems: [{ entity_id: 'e1', first_name: 'Ann', last_name: 'Oak', name: null, status: 'failed', code: '550' }]
  };

  it('counts what was sent, names who was not reached and reads again while it is under way', async () => {
    vi.useFakeTimers();
    await render(MailingProgress, { mailing: SENDING });
    expect(text('admin-mailing-progress')).toContain('"sent":6,"total":10');
    expect(text('admin-mailing-progress')).toContain('70');
    expect(text('admin-mailing-unsent')).toContain('"count":2');
    expect(byTestId('admin-mailing-problem-list')!.querySelector('a')!.getAttribute('href')).toBe('/contestants/e1');
    expect(text('admin-mailing-problem-list')).toContain('(550)');
    expect(byTestId('admin-mailing-continue')).toBeNull();
    await vi.advanceTimersByTimeAsync(3000);
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
    await expectNoAxeViolations(document.body);
  });

  it('offers to continue one that stands still, and to stop it', async () => {
    await render(MailingProgress, { mailing: { ...SENDING, stalled: true } });
    mocks.postAction.mockResolvedValue({ type: 'success' });
    await press('admin-mailing-continue');
    expect(mocks.postAction).toHaveBeenCalledWith('continue', {});
    await press('admin-mailing-stop');
    await press('admin-mailing-stop-confirm');
    expect(mocks.postAction).toHaveBeenLastCalledWith('stop', {});
  });

  it('says how many a stopped one never reached, and reads no more', async () => {
    vi.useFakeTimers();
    await render(MailingProgress, { mailing: { ...SENDING, status: 'stopped' } });
    expect(text('admin-mailing-never')).toContain('"count":3');
    expect(byTestId('admin-mailing-stop')).toBeNull();
    await vi.advanceTimersByTimeAsync(6000);
    expect(mocks.refreshAll).not.toHaveBeenCalled();
  });
});
