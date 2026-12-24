/**
 * The new-question page, mounted for real with the real form against fake contexts: the title, Back to questions, the form in its new mode with the category the load preselected or none, Add question as its save button, idle until something is entered, with Cancel beside it, the server's field errors in the error summary with the posted values kept, and a refusal by the admin gate read as a lost permission; axe clean empty and with errors.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type * as AppShared from '@openvaa/app-shared';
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
    heading.tabIndex = -1;
    heading.textContent = props.title;
    anchor.before(heading);
    props.children?.(anchor);
  }
}));
vi.mock('$app/navigation', () => ({
  beforeNavigate: () => undefined,
  goto: vi.fn(async (_url: unknown, _options?: unknown) => undefined),
  refreshAll: vi.fn(async () => undefined)
}));
vi.mock('$app/forms', () => ({ enhance: () => ({ destroy: () => undefined }) }));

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
});

function render(form: unknown = null, initialCategoryId: string | null = CAT_B) {
  const data = {
    categories: CATEGORIES,
    initialCategoryId,
    electionData: [],
    constituencyData: { groups: [], constituencies: [] }
  };
  const target = document.body.appendChild(document.createElement('div'));
  const mounted = mount(Page as Component<never>, { target, props: { data, form } as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return target;
}

function byTestId(root: ParentNode, testId: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

describe('the new question page', () => {
  it('is titled Add a question, links back to the questions and shows the empty new form on the preselected category', async () => {
    const target = render();
    expect(target.querySelector('h1')?.textContent?.trim()).toBe(`${E}.newTitle`);
    const back = byTestId(target, 'admin-question-editor-back') as HTMLAnchorElement;
    expect(back.tagName).toBe('A');
    expect(back.getAttribute('href')).toBe('/route/AdminAppQuestions');
    expect(back.textContent?.trim()).toBe(`${Q}.category.back`);
    expect(byTestId(target, 'admin-question-editor-form')).not.toBeNull();
    expect(byTestId(target, 'admin-question-editor-summary')).toBeNull();
    expect(target.querySelector('input[name="expectedVersion"]')).toBeNull();
    expect(byTestId(target, 'admin-question-editor-save')?.textContent?.trim()).toBe(`${E}.create`);
    expect((byTestId(target, 'admin-question-editor-category') as HTMLSelectElement).value).toBe(CAT_B);
    expect((byTestId(target, 'admin-question-editor-type') as HTMLSelectElement).value).toBe('');
    expect((byTestId(target, 'admin-question-editor-name-en') as HTMLTextAreaElement).value).toBe('');
    await expectNoAxeViolations(target);
  });

  it('keeps Add question idle, with its reason, until something is entered, and offers Cancel', () => {
    const target = render();
    const save = byTestId(target, 'admin-question-editor-save')!;
    expect(save.getAttribute('aria-disabled')).toBe('true');
    const reason = document.getElementById(save.getAttribute('aria-describedby')?.split(' ')[0] ?? '');
    expect(reason?.textContent?.trim()).toBe('adminApp.components.formActions.unchanged');
    expect(byTestId(target, 'admin-question-editor-cancel')?.textContent?.trim()).toBe('common.cancel');
  });

  it('with no category preselected, the category select starts on its placeholder', () => {
    const target = render(null, null);
    expect((byTestId(target, 'admin-question-editor-category') as HTMLSelectElement).value).toBe('');
  });

  it('shows the server field errors in the error summary and keeps the posted values', async () => {
    const target = render(
      {
        type: 'invalid',
        errors: [{ field: 'category_id', code: 'categoryMissing' }],
        values: {
          name: { en: 'Posted', fi: '', sv: '' },
          short_name: {},
          info: {},
          type: 'boolean',
          category_id: '',
          choices: [],
          settings: {},
          allowOpen: true,
          required: true,
          election_ids: null,
          constituency_ids: null,
          entity_type: null
        }
      },
      null
    );
    await tick();
    const summary = byTestId(target, 'admin-question-editor-errors');
    expect(summary?.textContent).toContain(`${E}.errors.categoryMissing`);
    expect((byTestId(target, 'admin-question-editor-name-en') as HTMLTextAreaElement).value).toBe('Posted');
    expect((byTestId(target, 'admin-question-editor-type') as HTMLSelectElement).value).toBe('boolean');
    await expectNoAxeViolations(target);
  });

  it('a refusal by the admin gate reads as a lost permission', () => {
    const target = render({ type: 'error', error: 'Forbidden' });
    expect(byTestId(target, 'admin-question-editor-refused')?.textContent).toContain(`${E}.refused.forbidden`);
  });
});
