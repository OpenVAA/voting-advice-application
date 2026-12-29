/**
 * The question editor page, mounted for real with the real form against fake contexts: the title naming the question, Back to questions, the always-mounted live region and the dismissible copy above Save question saying a question opened with `?created=1` was added as a draft, the parameter then taken out of the address, and saying the question was saved, and where it moved when its category changed; the form remounted on a new version with focus on Save question after a save; Reload question announcing the current version and moving focus to the title; nothing but the layout when the user was not admitted; axe clean.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type * as AppShared from '@openvaa/app-shared';
import type { AdminQuestionCategoryRow, AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { Component } from 'svelte';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const runCommand = vi.fn();

const context = {
  t,
  commands: fakeAdminCommands(runCommand),
  getRoute: { current: (route: string) => `/route/${route}` },
  get locale() {
    return 'en';
  }
};

const mocks = vi.hoisted(() => ({
  refreshAll: vi.fn(async () => undefined),
  goto: vi.fn(async () => undefined),
  page: { url: new URL('http://localhost/admin/questions/q'), state: {} }
}));

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, darkMode: false }) }));
vi.mock('#layouts/main/index.ts', () => ({
  MainContent: (anchor: Comment, props: { title: string; children?: (anchor: unknown) => void }) => {
    const heading = document.createElement('h1');
    heading.tabIndex = -1;
    heading.textContent = props.title;
    anchor.before(heading);
    props.children?.(anchor);
  }
}));
vi.mock('$app/navigation', () => ({
  beforeNavigate: () => undefined,
  goto: mocks.goto,
  refreshAll: mocks.refreshAll
}));
vi.mock('$app/state', () => ({ page: mocks.page }));

const POOL_LOCALES = ['en', 'fi', 'sv'];

vi.mock('@openvaa/app-shared', async (importOriginal) => {
  const original = await importOriginal<typeof AppShared>();
  return {
    ...original,
    staticSettings: {
      ...original.staticSettings,
      supportedLocales: POOL_LOCALES.map((code) => ({ code, name: `Lang-${code}`, isDefault: code === 'en' }))
    }
  };
});

const Page = (await import('./+page.svelte')).default;

const VERSION = '2026-12-14T10:00:00.123456+00:00';
const NEWER = '2026-12-14T10:05:00.654321+00:00';
const CAT_A = '00000000-0000-4000-8000-0000000000a1';
const CAT_B = '00000000-0000-4000-8000-0000000000a2';

function category(id: string, en: string, sortOrder: number): AdminQuestionCategoryRow {
  return {
    id,
    external_id: `category-${sortOrder}`,
    name: { en, fi: `${en} fi`, sv: `${en} sv` },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: sortOrder,
    draft: true,
    updated_at: VERSION,
    category_type: 'opinion'
  };
}

const CATEGORIES = [category(CAT_A, 'Economy', 1), category(CAT_B, 'Climate', 2)];

const QUESTION: AdminQuestionEditorRow = {
  id: '00000000-0000-4000-8000-0000000000b1',
  external_id: 'question-abcdefghij',
  name: { en: 'Taxes should rise', fi: 'Veroja nostettava', sv: 'Skatter höjas' },
  short_name: null,
  info: null,
  election_ids: null,
  constituency_ids: null,
  entity_type: null,
  sort_order: 1,
  draft: true,
  updated_at: VERSION,
  category_id: CAT_A,
  type: 'singleChoiceOrdinal',
  choices: [
    { id: 'choice-1', label: { en: 'Disagree', fi: 'Eri mieltä', sv: 'Av annan åsikt' }, normalizableValue: 1 },
    { id: 'choice-2', label: { en: 'Agree', fi: 'Samaa mieltä', sv: 'Av samma åsikt' }, normalizableValue: 2 }
  ],
  custom_data: null,
  allow_open: true,
  required: true
};

const PAGE_URL = `http://localhost/admin/questions/${QUESTION.id}`;

const Q = 'adminApp.questions';
const E = `${Q}.editor`;

let teardown: Array<() => void> = [];
let restoreDialogs: () => void;

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  runCommand.mockReset();
  mocks.refreshAll.mockClear();
  mocks.goto.mockClear();
  mocks.page.url = new URL(PAGE_URL);
});

function dataOf(question: AdminQuestionEditorRow | null = QUESTION) {
  return {
    question,
    categories: question ? CATEGORIES : [],
    counts: question ? { candidates: 0, parties: 0 } : null,
    electionData: [],
    constituencyData: { groups: [], constituencies: [] }
  };
}

function render(form: unknown = null, question: AdminQuestionEditorRow | null = QUESTION) {
  const props = $state({ data: dataOf(question), form });
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(Page as Component<never>, { target, props: props as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return { target, props };
}

/** The version a save of the form is made on. */
function versionSent(root: ParentNode): unknown {
  byTestId(root, 'admin-question-editor-form')!.dispatchEvent(
    new SubmitEvent('submit', { cancelable: true, bubbles: true })
  );
  const [name, payload] = runCommand.mock.lastCall!;
  expect(name).toBe('saveQuestion');
  return (payload as { expectedVersion: string }).expectedVersion;
}

function byTestId(root: ParentNode, testId: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

/** Wait until the live region holds a text, which it takes a delay to be given. */
async function announced(announcer: HTMLElement, text: string): Promise<void> {
  await vi.waitFor(() => expect(announcer.textContent?.trim()).toBe(text), { timeout: 3 * ANNOUNCEMENT_DELAY_MS });
}

describe('the question editor page', () => {
  it('names the question in its title, links back to the questions, keeps an empty outcome banner and shows the edit form', async () => {
    const { target } = render();
    expect(target.querySelector('h1')?.textContent?.trim()).toBe(`${E}.editTitle{"question":"Taxes should rise"}`);
    const back = byTestId(target, 'admin-question-editor-back') as HTMLAnchorElement;
    expect(back.tagName).toBe('A');
    expect(back.getAttribute('href')).toBe('/route/AdminAppQuestions');
    expect(back.textContent?.trim()).toBe(`${Q}.category.back`);
    const banner = byTestId(target, 'admin-question-editor-status');
    expect(banner).not.toBeNull();
    expect(banner?.textContent?.trim()).toBe('');
    expect(byTestId(target, 'admin-question-editor-form')).not.toBeNull();
    expect(byTestId(target, 'admin-question-editor-summary')).not.toBeNull();
    expect(versionSent(target)).toBe(VERSION);
    await expectNoAxeViolations(target);
  });

  it('opened with ?created=1, says the question was added as a draft and takes the parameter out of the address', async () => {
    mocks.page.url = new URL(`${PAGE_URL}?created=1&other=x`);
    const { target } = render();
    const announcer = byTestId(target, 'admin-question-editor-announcer');
    expect(announcer?.getAttribute('role')).toBe('status');
    expect(byTestId(target, 'admin-question-editor-status')?.textContent?.trim()).toBe(
      `${E}.created{"question":"Taxes should rise"}`
    );
    expect(mocks.goto).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalledTimes(1));
    const [url, options] = mocks.goto.mock.calls[0] as unknown as [URL, Record<string, unknown>];
    expect(url.href).toBe(`${PAGE_URL}?other=x`);
    expect(options).toMatchObject({ replace: true, shallow: true });
    await announced(announcer!, `${E}.created{"question":"Taxes should rise"}`);
    await expectNoAxeViolations(target);
  });

  it('without ?created=1 says nothing and leaves the address alone', async () => {
    mocks.page.url = new URL(`${PAGE_URL}?created=0`);
    const { target } = render();
    expect(byTestId(target, 'admin-question-editor-status')?.textContent?.trim()).toBe('');
    await new Promise((resolve) => setTimeout(resolve));
    expect(mocks.goto).not.toHaveBeenCalled();
  });

  it('after a save, the saved outcome replaces the created one', () => {
    mocks.page.url = new URL(`${PAGE_URL}?created=1`);
    const { target, props } = render();
    props.data = dataOf({ ...QUESTION, updated_at: NEWER });
    props.form = { type: 'saved', version: NEWER, movedTo: null };
    flushSync();
    expect(byTestId(target, 'admin-question-editor-status')?.textContent?.trim()).toBe(
      `${E}.saved{"question":"Taxes should rise"}`
    );
  });

  it('announces the saved outcome from one live region that survives the form remounting on the new version, and shows it above Save question', async () => {
    const { target, props } = render();
    const announcer = byTestId(target, 'admin-question-editor-announcer')!;
    expect(announcer.getAttribute('aria-live')).toBe('polite');
    expect(announcer.classList.contains('sr-only')).toBe(true);
    expect(announcer.closest('[data-testid="admin-question-editor-form"]')).toBeNull();
    expect(announcer.textContent?.trim()).toBe('');
    const form = byTestId(target, 'admin-question-editor-form');
    props.data = dataOf({ ...QUESTION, updated_at: NEWER });
    props.form = { type: 'saved', version: NEWER, movedTo: null };
    flushSync();
    expect(byTestId(target, 'admin-question-editor-form')).not.toBe(form);
    expect(byTestId(target, 'admin-question-editor-announcer')).toBe(announcer);
    await announced(announcer, `${E}.saved{"question":"Taxes should rise"}`);
    const status = byTestId(target, 'admin-question-editor-status')!;
    expect(status.closest('[data-testid="admin-question-editor-form"]')).not.toBeNull();
    expect(status.getAttribute('role')).toBeNull();
    expect(status.textContent?.trim()).toBe(`${E}.saved{"question":"Taxes should rise"}`);
  });

  it('an untitled question is named by the untitled text', () => {
    const { target } = render(null, { ...QUESTION, name: null });
    expect(target.querySelector('h1')?.textContent?.trim()).toBe(`${E}.editTitle{"question":"${Q}.question.untitled"}`);
  });

  it('says the question was saved, remounts the form on the new version and keeps focus on Save question', async () => {
    const { target, props } = render();
    const name = byTestId(target, 'admin-question-editor-name-en') as HTMLTextAreaElement;
    name.value = 'Typed';
    props.data = dataOf({ ...QUESTION, name: { ...QUESTION.name, en: 'Stored' }, updated_at: NEWER });
    props.form = { type: 'saved', version: NEWER, movedTo: null };
    flushSync();
    await tick();
    expect(byTestId(target, 'admin-question-editor-status')?.textContent?.trim()).toBe(
      `${E}.saved{"question":"Stored"}`
    );
    expect((byTestId(target, 'admin-question-editor-name-en') as HTMLTextAreaElement).value).toBe('Stored');
    expect(versionSent(target)).toBe(NEWER);
    expect(document.activeElement).toBe(byTestId(target, 'admin-question-editor-save'));
    await expectNoAxeViolations(target);
  });

  it('Save question again that lands: the data refreshed before the reply arrives does not bring the conflict back, and focus goes to Save question', async () => {
    const bumped = { ...QUESTION, updated_at: NEWER };
    const { target, props } = render({ type: 'changed', current: bumped, counts: null });
    expect(byTestId(target, 'admin-question-editor-conflict')).not.toBeNull();
    const saved = '2026-12-14T10:09:00.000001+00:00';
    props.data = dataOf({ ...QUESTION, name: { ...QUESTION.name, en: 'Stored' }, updated_at: saved });
    flushSync();
    expect(byTestId(target, 'admin-question-editor-conflict')).toBeNull();
    props.form = { type: 'saved', version: saved, movedTo: null };
    flushSync();
    await tick();
    expect(byTestId(target, 'admin-question-editor-conflict')).toBeNull();
    expect(byTestId(target, 'admin-question-editor-status')?.textContent?.trim()).toBe(
      `${E}.saved{"question":"Stored"}`
    );
    expect(versionSent(target)).toBe(saved);
    await vi.waitFor(() => expect(document.activeElement).toBe(byTestId(target, 'admin-question-editor-save')));
  });

  it('a save that lands is followed by focus on Save question when the data is refreshed before the reply', async () => {
    const { target, props } = render();
    (target.querySelector('h1') as HTMLElement).focus();
    props.data = dataOf({ ...QUESTION, updated_at: NEWER });
    flushSync();
    props.form = { type: 'saved', version: NEWER, movedTo: null };
    flushSync();
    await vi.waitFor(() => expect(document.activeElement).toBe(byTestId(target, 'admin-question-editor-save')));
  });

  it('a save into another category also says it is now last there', () => {
    const { target, props } = render();
    props.data = dataOf({ ...QUESTION, category_id: CAT_B, updated_at: NEWER });
    props.form = { type: 'saved', version: NEWER, movedTo: CAT_B };
    flushSync();
    expect(byTestId(target, 'admin-question-editor-status')?.textContent?.trim()).toBe(
      `${E}.saved{"question":"Taxes should rise"} ${E}.movedCategory{"category":"Climate"}`
    );
  });

  it('Reload question loads the current version, moves focus to the title and says so', async () => {
    const changed = { type: 'changed', current: { ...QUESTION, updated_at: NEWER }, counts: null };
    const { target, props } = render(changed);
    const reload = byTestId(target, 'admin-question-editor-reload') as HTMLButtonElement;
    expect(reload).not.toBeNull();
    mocks.refreshAll.mockImplementationOnce(async () => {
      props.data = dataOf({ ...QUESTION, updated_at: NEWER });
    });
    reload.click();
    await vi.waitFor(() => expect(document.activeElement).toBe(target.querySelector('h1')));
    flushSync();
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
    expect(byTestId(target, 'admin-question-editor-status')?.textContent?.trim()).toBe(`${E}.reloaded`);
    expect(byTestId(target, 'admin-question-editor-conflict')).toBeNull();
    expect(versionSent(target)).toBe(NEWER);
  });

  it('a refusal by the admin gate reads as a lost permission, with Back to questions', () => {
    const { target } = render({ type: 'error', error: 'Forbidden' });
    const refused = byTestId(target, 'admin-question-editor-refused');
    expect(refused?.textContent).toContain(`${E}.refused.forbidden`);
    expect(refused?.querySelector('a')?.getAttribute('href')).toBe('/route/AdminAppQuestions');
  });

  it('a user the layout did not admit gets no form', () => {
    const { target } = render(null, null);
    expect(byTestId(target, 'admin-question-editor-form')).toBeNull();
  });

  it('elections or constituencies the root layout could not read → an error alert and no form', () => {
    const { target, props } = render();
    props.data = { ...dataOf(), electionData: new Error('down') as never };
    flushSync();
    expect(byTestId(target, 'admin-question-editor-form')).toBeNull();
    expect(byTestId(target, 'admin-questions-scope-failed')?.textContent).toContain('adminApp.questions.scopeFailed');
  });
});
