/**
 * The category page, mounted for real against fake contexts: the title naming the category, Back to questions, the always-mounted live region announcing that the category was saved outside the remounting form, its visible copy above Save category, and the form remounted with the stored values when the category's version changes; axe clean.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import type { AdminQuestionCategoryRow } from '@openvaa/app-shared';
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

vi.mock('#lib/contexts/admin/index.ts', () => ({ getAdminContext: () => context }));
vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, darkMode: false }) }));
vi.mock('#layouts/main/index.ts', () => ({
  MainContent: (anchor: Comment, props: { title: string; children?: (anchor: unknown) => void }) => {
    const heading = document.createElement('h1');
    heading.textContent = props.title;
    anchor.before(heading);
    props.children?.(anchor);
  }
}));
vi.mock('$app/navigation', () => ({
  beforeNavigate: () => undefined,
  goto: vi.fn(async () => undefined),
  refreshAll: vi.fn(async () => undefined)
}));

const Page = (await import('./+page.svelte')).default;

const VERSION = '2026-12-14T10:00:00.123456+00:00';
const NEWER = '2026-12-14T10:05:00.654321+00:00';

const CATEGORY = {
  id: '00000000-0000-4000-8000-0000000000a1',
  external_id: 'category-abcdefghij',
  name: { en: 'Economy', fi: 'Talous' },
  short_name: null,
  info: null,
  election_ids: null,
  constituency_ids: null,
  entity_type: null,
  sort_order: 3,
  draft: true,
  updated_at: VERSION,
  category_type: 'opinion'
} satisfies AdminQuestionCategoryRow;

const Q = 'adminApp.questions';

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
});

function dataOf(category: AdminQuestionCategoryRow = CATEGORY) {
  return { category, answerTotal: 2, electionData: [], constituencyData: { groups: [], constituencies: [] } };
}

function render(form: unknown = null) {
  const props = $state({ data: dataOf(), form });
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
  byTestId(root, 'admin-question-category-form')!.dispatchEvent(
    new SubmitEvent('submit', { cancelable: true, bubbles: true })
  );
  const [name, payload] = runCommand.mock.lastCall!;
  expect(name).toBe('saveQuestionCategory');
  return (payload as { expectedVersion: string }).expectedVersion;
}

function byTestId(root: ParentNode, testId: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

/** Wait until the live region holds a text, which it takes a delay to be given. */
async function announced(announcer: HTMLElement, text: string): Promise<void> {
  await vi.waitFor(() => expect(announcer.textContent?.trim()).toBe(text), { timeout: 3 * ANNOUNCEMENT_DELAY_MS });
}

describe('the category page', () => {
  it('names the category in its title, links back to the questions and keeps an empty announcer mounted outside the form', async () => {
    const { target } = render();
    expect(target.querySelector('h1')?.textContent?.trim()).toBe(`${Q}.category.editTitle{"category":"Economy"}`);
    const back = byTestId(target, 'admin-question-category-back') as HTMLAnchorElement;
    expect(back.tagName).toBe('A');
    expect(back.getAttribute('href')).toBe('/route/AdminAppQuestions');
    expect(back.textContent?.trim()).toBe(`${Q}.category.back`);
    const announcer = byTestId(target, 'admin-question-category-announcer');
    expect(announcer?.getAttribute('role')).toBe('status');
    expect(announcer?.getAttribute('aria-live')).toBe('polite');
    expect(announcer?.classList.contains('sr-only')).toBe(true);
    expect(announcer?.closest('[data-testid="admin-question-category-form"]')).toBeNull();
    expect(announcer?.textContent?.trim()).toBe('');
    expect(byTestId(target, 'admin-question-category-save')).not.toBeNull();
    await expectNoAxeViolations(target);
  });

  it('says the category was saved, announced and above Save category', async () => {
    const { target } = render({ type: 'saved', version: VERSION });
    const saved = `${Q}.category.saved{"category":"Economy"}`;
    await announced(byTestId(target, 'admin-question-category-announcer')!, saved);
    const status = byTestId(target, 'admin-question-category-status')!;
    expect(status.closest('[data-testid="admin-question-category-form"]')).not.toBeNull();
    expect(status.textContent?.trim()).toBe(saved);
  });

  it('keeps the same announcer when a save remounts the form with the new version, and announces a second save', async () => {
    const { target, props } = render();
    const announcer = byTestId(target, 'admin-question-category-announcer')!;
    const form = byTestId(target, 'admin-question-category-form');
    props.data = dataOf({ ...CATEGORY, updated_at: NEWER });
    props.form = { type: 'saved', version: NEWER };
    flushSync();
    expect(byTestId(target, 'admin-question-category-form')).not.toBe(form);
    expect(byTestId(target, 'admin-question-category-announcer')).toBe(announcer);
    const saved = `${Q}.category.saved{"category":"Economy"}`;
    await announced(announcer, saved);
    props.form = { type: 'saved', version: NEWER };
    flushSync();
    expect(announcer.textContent?.trim()).toBe('');
    await announced(announcer, saved);
  });

  it('remounts the form with the stored values when the category has a new version', () => {
    const { target, props } = render();
    const name = byTestId(target, 'admin-question-category-name-en') as HTMLInputElement;
    name.value = 'Typed';
    props.data = dataOf({ ...CATEGORY, name: { en: 'Stored' }, updated_at: NEWER });
    flushSync();
    expect((byTestId(target, 'admin-question-category-name-en') as HTMLInputElement).value).toBe('Stored');
    expect(versionSent(target)).toBe(NEWER);
  });
});
