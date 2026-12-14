/**
 * The category page, mounted for real against fake contexts: the title naming the category, Back to questions, the always-mounted outcome banner saying the category was saved, and the form remounted with the stored values when the category's version changes; axe clean.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { AdminQuestionCategoryRow } from '@openvaa/app-shared';
import type { Component } from 'svelte';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const context = {
  t,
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
vi.mock('$app/navigation', () => ({ invalidateAll: vi.fn(async () => undefined) }));
vi.mock('$app/forms', () => ({ enhance: () => ({ destroy: () => undefined }) }));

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
});

function dataOf(category: AdminQuestionCategoryRow = CATEGORY) {
  return { category, answerTotal: 2, elections: [], constituencies: [] };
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

function byTestId(root: ParentNode, testId: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

describe('the category page', () => {
  it('names the category in its title, links back to the questions and keeps an empty outcome banner mounted', async () => {
    const { target } = render();
    expect(target.querySelector('h1')?.textContent?.trim()).toBe(`${Q}.category.editTitle{"category":"Economy"}`);
    const back = byTestId(target, 'admin-question-category-back') as HTMLAnchorElement;
    expect(back.tagName).toBe('A');
    expect(back.getAttribute('href')).toBe('/route/AdminAppQuestions');
    expect(back.textContent?.trim()).toBe(`${Q}.category.back`);
    const banner = byTestId(target, 'admin-question-category-status');
    expect(banner).not.toBeNull();
    expect(banner?.textContent?.trim()).toBe('');
    expect(byTestId(target, 'admin-question-category-save')).not.toBeNull();
    await expectNoAxeViolations(target);
  });

  it('says the category was saved', () => {
    const { target } = render({ type: 'saved', version: VERSION });
    expect(byTestId(target, 'admin-question-category-status')?.textContent?.trim()).toBe(
      `${Q}.category.saved{"category":"Economy"}`
    );
  });

  it('remounts the form with the stored values when the category has a new version', () => {
    const { target, props } = render();
    const name = byTestId(target, 'admin-question-category-name-en') as HTMLInputElement;
    name.value = 'Typed';
    props.data = dataOf({ ...CATEGORY, name: { en: 'Stored' }, updated_at: NEWER });
    flushSync();
    expect((byTestId(target, 'admin-question-category-name-en') as HTMLInputElement).value).toBe('Stored');
    expect((target.querySelector('input[name="expectedVersion"]') as HTMLInputElement).value).toBe(NEWER);
  });
});
