/**
 * The parts of a mass mail's page: the texts and the variables put in them, the preview, the test and the confirmed sending of a draft, and the progress of one that was started.
 */
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type { MailingPreview } from '@openvaa/app-shared';
import type { Component } from 'svelte';
import type { MailingDetails } from '#lib/api/adminWriter.ts';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const mocks = vi.hoisted(() => ({
  track: vi.fn(),
  runCommand: vi.fn(),
  refreshAll: vi.fn(async () => undefined),
  invalidate: vi.fn(async () => undefined),
  focusNavigationTarget: vi.fn()
}));
vi.mock('#lib/utils/focusNavigationTarget.ts', () => ({ focusNavigationTarget: mocks.focusNavigationTarget }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => ({ t, locale: 'en', track: mocks.track }) }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({
    commands: fakeAdminCommands(mocks.runCommand),
    track: mocks.track,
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
vi.mock('$app/navigation', () => ({
  beforeNavigate: vi.fn(),
  goto: vi.fn(),
  invalidate: mocks.invalidate,
  refreshAll: mocks.refreshAll
}));

const { MailingForm, MailingProgress, MailingSend } = await import('./index');

const DRAFT: MailingDetails = {
  id: 'm',
  kind: 'message',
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
  group: { count: 2 },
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
  text_problems: [],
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
beforeEach(() => mocks.runCommand.mockReset());
afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
  mocks.track.mockClear();
  mocks.refreshAll.mockClear();
  mocks.invalidate.mockClear();
  mocks.focusNavigationTarget.mockClear();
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
    mocks.runCommand.mockResolvedValueOnce({ type: 'success', data: { preview: { ...PREVIEW, ...preview } } });
}
async function renderSend(inactive?: boolean): Promise<void> {
  await render(MailingSend, { mailing: DRAFT, inactive });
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
    expect(document.activeElement).toBe(body);
    expect(byTestId('admin-mailing-save-first')).not.toBeNull();
    expect(byTestId('admin-mailing-send')).toBeNull();
    byTestId<HTMLFormElement>('admin-mailing-form')!.requestSubmit();
    expect(mocks.runCommand).toHaveBeenLastCalledWith('saveMailing', {
      id: 'm',
      expectedVersion: DRAFT.updated_at,
      templates: { en: { subject: 'Hi', body: 'Dear {{candidate.first_name}}' }, fi: { subject: '', body: '' } }
    });
  });

  it('says that the mail was sent meanwhile, and offers to reload', async () => {
    previewing({});
    await render(MailingForm, { mailing: DRAFT, form: { type: 'started' as const }, cancelHref: '/' });
    expect(text('admin-mailing-refused')).toContain('refusals.notFound');
    await press('admin-mailing-started-reload');
    expect(mocks.refreshAll).toHaveBeenCalled();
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

  it('announces the end of a count in the region that said it began', async () => {
    const { promise, resolve } = Promise.withResolvers<unknown>();
    mocks.runCommand.mockReturnValueOnce(promise);
    await render(MailingSend, { mailing: DRAFT });
    const region = byTestId('admin-mailing-blocked')!;
    expect(region.getAttribute('role')).toBe('status');
    expect(region.textContent).toContain('send.counting');
    resolve({ type: 'success', data: { preview: PREVIEW } });
    await vi.waitFor(() => {
      flushSync();
      expect(region.textContent).toContain('send.recipients{"count":2}');
    });
    expect(byTestId('admin-mailing-blocked')).toBe(region);
  });

  it('says that a first count failed, and not that it is still counting', async () => {
    mocks.runCommand.mockResolvedValueOnce({ type: 'failure', status: 500, data: { type: 'error' } });
    await render(MailingSend, { mailing: DRAFT });
    await vi.waitFor(() => {
      flushSync();
      expect(text('admin-mailing-notice')).toContain('refusals.failure');
    });
    expect(text('admin-mailing-blocked')).toContain('refusals.failure');
    previewing({});
    await press('admin-mailing-recount');
    expect(text('admin-mailing-notice')).toBe('');
    expect(text('admin-mailing-blocked')).toContain('{"count":2}');
  });

  it('keeps the error of a recount that failed after a changed group', async () => {
    previewing({});
    await renderSend();
    mocks.runCommand
      .mockResolvedValueOnce({ type: 'failure', status: 422, data: { reason: 'changed' } })
      .mockResolvedValueOnce({ type: 'failure', status: 500, data: { type: 'error' } });
    await press('admin-mailing-send');
    await press('admin-mailing-send-confirm');
    await vi.waitFor(() => expect(text('admin-mailing-notice')).toContain('refusals.failure'));
    expect(text('admin-mailing-notice')).not.toContain('send.changed');
  });

  it('marks the language of the copy on its texts and not on its label', async () => {
    previewing({ sample: { ...PREVIEW.sample!, locale: 'fi' } });
    await renderSend();
    const sample = byTestId('admin-mailing-sample')!;
    expect(sample.hasAttribute('lang')).toBe(false);
    expect([...sample.querySelectorAll('p')].map(({ lang }) => lang)).toEqual(['fi', 'fi']);
  });

  it('sends what was confirmed, and tells a changed group before it can be confirmed again', async () => {
    previewing({});
    await renderSend();
    mocks.runCommand.mockResolvedValueOnce({ type: 'failure', status: 422, data: { reason: 'changed' } });
    previewing({ digest: 'd2', recipients: 1 });
    await press('admin-mailing-send');
    await press('admin-mailing-send-confirm');
    expect(mocks.runCommand).toHaveBeenCalledWith('startMailing', {
      id: 'm',
      preview: { digest: 'd1', updated_at: PREVIEW.updated_at, recipients: 2 }
    });
    await vi.waitFor(() => expect(text('admin-mailing-notice')).toContain('"before":2,"now":1'));
    expect(mocks.refreshAll).not.toHaveBeenCalled();
    expect(mocks.track).not.toHaveBeenCalled();
    expect(mocks.focusNavigationTarget).not.toHaveBeenCalled();
    mocks.runCommand.mockResolvedValueOnce({ type: 'success', data: { recipients: 1 } });
    await press('admin-mailing-send');
    expect(text('admin-mailing-send-dialog')).toContain('{"count":1}');
    await press('admin-mailing-send-confirm');
    expect(mocks.runCommand).toHaveBeenLastCalledWith('startMailing', {
      id: 'm',
      preview: { digest: 'd2', updated_at: PREVIEW.updated_at, recipients: 1 }
    });
    expect(mocks.track.mock.calls).toEqual([
      ['adminMailing_started', { kind: 'message', entityType: 'candidate', recipients: 1 }]
    ]);
    expect(mocks.refreshAll).toHaveBeenCalled();
    expect(mocks.focusNavigationTarget).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['notReady', { text_problems: [{ code: 'needs-account' as const, locale: 'en', variable: 'account.email' }] }],
    ['empty', { recipients: 0 }],
    ['refusals.limit', { left: 1 }],
    ['refusals.overLimit{"limit":1}', { left: 1, limit: 1 }],
    ['outdated', { updated_at: '2026-01-02T10:00:00Z' }]
  ])('cannot send: %s', async (reason, preview) => {
    previewing(preview);
    await renderSend();
    expect(text('admin-mailing-blocked')).toContain(reason);
    expect(byTestId('admin-mailing-send')!.getAttribute('aria-disabled')).toBe('true');
    expect(byTestId('admin-mailing-reload') !== null).toBe(reason === 'outdated');
    if (reason === 'notReady') expect(text('admin-mailing-problems')).toContain('account.email');
  });

  it('cannot send while the project is suspended or archived, whatever else keeps it', async () => {
    previewing({ recipients: 0 });
    await renderSend(true);
    expect(text('admin-mailing-blocked')).toContain('send.inactive');
    expect(byTestId('admin-mailing-send')!.getAttribute('aria-disabled')).toBe('true');
    await expectNoAxeViolations(document.body);
  });

  it.each([
    ['the project’s own limit', undefined, 'send.limit{'],
    ['the limit its account shares', true, 'send.limitShared{']
  ] as const)('says what is left of %s', async (_case, shared, key) => {
    previewing({ shared });
    await renderSend();
    expect(text('admin-mailing-limit')).toContain(key);
  });

  it('mails the copy to the administrator, or says why not', async () => {
    previewing({});
    await renderSend();
    mocks.runCommand.mockResolvedValueOnce({ type: 'success', data: { email: 'me@example.org' } });
    await press('admin-mailing-test');
    expect(text('admin-mailing-notice')).toContain('me@example.org');
    expect(text('admin-mailing-limit')).toContain('"left":49');
    mocks.runCommand.mockResolvedValueOnce({ type: 'failure', data: { reason: 'limit' } });
    await press('admin-mailing-test');
    expect(text('admin-mailing-notice')).toContain('refusals.limit');
  });
});

describe('MailingProgress', () => {
  const SENDING: MailingDetails = {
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
    expect(text('admin-mailing-problem-list')).toContain(
      'problems.withCode{"problem":"adminApp.mailings.progress.problems.failed","code":"550"}'
    );
    expect(byTestId('admin-mailing-continue')).toBeNull();
    await vi.advanceTimersByTimeAsync(3000);
    expect(mocks.invalidate).toHaveBeenCalledExactlyOnceWith('app:admin-mailing');
    expect(mocks.refreshAll).not.toHaveBeenCalled();
    vi.useRealTimers();
    await expectNoAxeViolations(document.body);
  });

  it('offers to continue one that stands still, and to stop it', async () => {
    await render(MailingProgress, { mailing: { ...SENDING, stalled: true } });
    mocks.runCommand.mockResolvedValue({ type: 'success', status: 200, data: {} });
    await press('admin-mailing-continue');
    expect(mocks.runCommand).toHaveBeenCalledWith('continueMailing', { id: 'm' });
    await press('admin-mailing-stop');
    await press('admin-mailing-stop-confirm');
    expect(mocks.runCommand).toHaveBeenLastCalledWith('stopMailing', { id: 'm' });
  });

  it('says why it stands still in a suspended project, where it can be stopped and not continued', async () => {
    await render(MailingProgress, { mailing: { ...SENDING, stalled: true }, paused: true });
    expect(text('admin-mailing-paused')).toContain('adminApp.mailings.progress.paused');
    expect(byTestId('admin-mailing-continue')).toBeNull();
    expect(byTestId('admin-mailing-stop')).not.toBeNull();
    await expectNoAxeViolations(document.body);
  });

  it('moves focus to the page when the Stop button is gone, and leaves it when it is not', async () => {
    const props = $state({ mailing: SENDING });
    await render(MailingProgress, props);
    mocks.runCommand.mockResolvedValue({ type: 'success', status: 200, data: {} });
    await press('admin-mailing-stop');
    await press('admin-mailing-stop-confirm');
    expect(mocks.focusNavigationTarget).not.toHaveBeenCalled();
    mocks.refreshAll.mockImplementationOnce(async () => {
      props.mailing = { ...SENDING, status: 'stopped' };
    });
    await press('admin-mailing-stop');
    await press('admin-mailing-stop-confirm');
    expect(mocks.focusNavigationTarget).toHaveBeenCalledTimes(1);
  });

  it('moves focus to the page when the Continue button is gone, and leaves it when it is not', async () => {
    const props = $state<{ mailing: MailingDetails }>({ mailing: { ...SENDING, stalled: true } });
    await render(MailingProgress, props);
    mocks.runCommand.mockResolvedValueOnce({ type: 'failure', status: 500, data: { type: 'error' } });
    await press('admin-mailing-continue');
    expect(mocks.focusNavigationTarget).not.toHaveBeenCalled();
    mocks.runCommand.mockResolvedValue({ type: 'success', status: 200, data: {} });
    mocks.refreshAll.mockImplementationOnce(async () => {
      props.mailing = SENDING;
    });
    await press('admin-mailing-continue');
    expect(mocks.focusNavigationTarget).toHaveBeenCalledTimes(1);
  });

  it('shows what was sent in a language the project no longer offers, after the others', async () => {
    const templates = { sv: { subject: 'Hej', body: 'Text' }, en: { subject: 'Hi', body: 'Text' } };
    await render(MailingProgress, { mailing: { ...SENDING, status: 'sent', templates } });
    const shown = [...document.querySelectorAll('article')].map((article) => article.dataset.testid);
    expect(shown).toEqual(['admin-mailing-text-en', 'admin-mailing-text-sv']);
  });

  it('says what an announcement tells its recipients, in place of texts', async () => {
    await render(MailingProgress, { mailing: { ...SENDING, kind: 'announcement', subject: {}, templates: {} } });
    expect(text('admin-mailing-announcement')).toBe('adminApp.mailings.announcement.text');
    expect(document.getElementById('admin-mailing-texts-title')).toBeNull();
    expect(text('admin-mailing-progress')).toContain('"sent":6,"total":10');
    await expectNoAxeViolations(document.body);
  });

  it('says how many a stopped one never reached, and reads no more', async () => {
    vi.useFakeTimers();
    await render(MailingProgress, { mailing: { ...SENDING, status: 'stopped' } });
    expect(text('admin-mailing-never')).toContain('"count":3');
    expect(byTestId('admin-mailing-stop')).toBeNull();
    await vi.advanceTimersByTimeAsync(6000);
    expect(mocks.invalidate).not.toHaveBeenCalled();
  });
});
