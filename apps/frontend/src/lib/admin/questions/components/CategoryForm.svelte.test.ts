/**
 * `CategoryForm.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters: the two sections with a localized name, short name and description per project locale, the type with Opinion first and default, the scope groups shown by what the project holds, the read-only external id and the version when editing; the error summary and field errors after a refused save; the conflict banner with Reload category, the newer version and Save category again; the type-change confirmation before a save that changes an answered category's type; and no axe violation in each state.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type * as AppShared from '@openvaa/app-shared';
import type { AdminQuestionCategoryRow } from '@openvaa/app-shared';
import type { CategoryFormProps } from './CategoryForm.type';

/** A language's name in the fake context's UI locale, as `Intl.DisplayNames` gives it. */
function lang(code: string): string {
  return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code;
}

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const context = {
  t,
  get locale() {
    return 'en';
  }
};

const mocks = vi.hoisted(() => ({
  invalidateAll: vi.fn(async () => undefined),
  /** The enhance callback of the form, and the form. */
  enhanced: [] as Array<{ form: HTMLFormElement; submit: (input: unknown) => unknown }>
}));

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, darkMode: false }) }));
vi.mock('$app/navigation', () => ({ invalidateAll: mocks.invalidateAll }));
vi.mock('$app/forms', () => ({
  enhance: (form: HTMLFormElement, submit: (input: unknown) => unknown) => {
    mocks.enhanced.push({ form, submit });
    return { destroy: () => undefined };
  }
}));

const LOCALES = ['en', 'fi', 'sv'];

vi.mock('@openvaa/app-shared', async (importOriginal) => {
  const original = await importOriginal<typeof AppShared>();
  return {
    ...original,
    staticSettings: {
      ...original.staticSettings,
      supportedLocales: LOCALES.map((code) => ({ code, name: `Lang-${code}`, isDefault: code === 'en' }))
    }
  };
});

const { CategoryForm } = await import('./index');

const VERSION = '2026-12-14T10:00:00.123456+00:00';
const NEWER = '2026-12-14T10:05:00.654321+00:00';
const EL_1 = '00000000-0000-4000-8000-0000000000e1';
const EL_2 = '00000000-0000-4000-8000-0000000000e2';
const CO_1 = '00000000-0000-4000-8000-0000000000c1';

const ELECTIONS = [
  { id: EL_1, name: 'Election one' },
  { id: EL_2, name: 'Election two' }
];
const CONSTITUENCIES = [{ id: CO_1, name: 'North' }];

const CATEGORY = {
  id: '00000000-0000-4000-8000-0000000000a1',
  external_id: 'category-abcdefghij',
  name: { en: 'Economy', fi: 'Talous', da: 'Økonomi' },
  short_name: { en: 'Eco' },
  info: null,
  election_ids: [EL_2],
  constituency_ids: null,
  entity_type: ['organization'],
  sort_order: 3,
  draft: true,
  updated_at: VERSION,
  category_type: 'opinion'
} satisfies AdminQuestionCategoryRow;

const Q = 'adminApp.questions';

let teardown: Array<() => void> = [];
let restoreDialogs: () => void;
let restoreRequestSubmit: () => void;
const requestSubmit = vi.fn();

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
  const original = HTMLFormElement.prototype.requestSubmit;
  HTMLFormElement.prototype.requestSubmit = requestSubmit;
  restoreRequestSubmit = () => (HTMLFormElement.prototype.requestSubmit = original);
});

afterAll(() => {
  restoreDialogs();
  restoreRequestSubmit();
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  mocks.enhanced.length = 0;
  mocks.invalidateAll.mockClear();
  requestSubmit.mockClear();
});

function render(props: Partial<CategoryFormProps> = {}): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(CategoryForm, {
    target,
    props: { mode: 'new', elections: ELECTIONS, constituencies: CONSTITUENCIES, ...props } as CategoryFormProps
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function byTestId(root: ParentNode, testId: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

function input(root: ParentNode, testId: string): HTMLInputElement {
  return byTestId(root, testId) as HTMLInputElement;
}

function legends(root: ParentNode): Array<string> {
  return [...root.querySelectorAll('legend')].map((legend) => legend.textContent?.trim() ?? '');
}

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await tick();
    await Promise.resolve();
  }
  flushSync();
}

/** Submit the form through its enhance callback; answers whether it was cancelled, and the callback it returned. */
async function submit(): Promise<{ cancelled: boolean; after?: (input: { update: () => Promise<void> }) => unknown }> {
  const entry = mocks.enhanced.at(-1)!;
  let cancelled = false;
  const after = (await entry.submit({
    cancel: () => (cancelled = true),
    formElement: entry.form,
    formData: new FormData(entry.form)
  })) as ((input: { update: () => Promise<void> }) => unknown) | undefined;
  return { cancelled, after };
}

function openDialog(): HTMLDialogElement | undefined {
  return [...document.querySelectorAll('dialog')].find((element) => element.open);
}

describe('CategoryForm', () => {
  it('for a new category: the names in every project locale, Opinion by default, the scope groups, no external id', async () => {
    const target = render();
    const form = target.querySelector('form')!;
    expect(form.getAttribute('method')?.toUpperCase()).toBe('POST');
    expect(form.getAttribute('action')).toBe('?/save');
    expect([...form.querySelectorAll('h2')].map((heading) => heading.textContent?.trim())).toEqual([
      `${Q}.category.sections.names`,
      `${Q}.category.sections.scope`
    ]);
    for (const prefix of ['name', 'short-name', 'info'])
      for (const code of LOCALES) expect(input(target, `admin-question-category-${prefix}-${code}`)).not.toBeNull();
    expect(input(target, 'admin-question-category-name-en').required).toBe(true);
    expect(input(target, 'admin-question-category-name-fi').required).toBe(false);
    expect(input(target, 'admin-question-category-info-en').tagName).toBe('TEXTAREA');
    expect(input(target, 'admin-question-category-name-en').name).toBe('name.en');
    const radios = [...target.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios.map((radio) => radio.value)).toEqual(['opinion', 'info']);
    expect(radios.map((radio) => radio.checked)).toEqual([true, false]);
    expect(target.textContent).toContain(`${Q}.categoryTypes.opinionHint`);
    expect(legends(target)).toEqual(
      expect.arrayContaining([
        `${Q}.fields.categoryType`,
        `${Q}.fields.elections`,
        `${Q}.fields.constituencies`,
        `${Q}.fields.entityTypes`
      ])
    );
    expect([...target.querySelectorAll<HTMLInputElement>('input[name="entity_type"]')].map((box) => box.value)).toEqual(
      ['candidate', 'organization']
    );
    expect(byTestId(target, 'admin-question-category-external-id')).toBeNull();
    expect(target.querySelector('input[name="expectedVersion"]')).toBeNull();
    const save = byTestId(target, 'admin-question-category-save')!;
    expect(save.textContent?.trim()).toBe(`${Q}.category.save`);
    expect(save.getAttribute('type')).toBe('submit');
    expect(byTestId(target, 'admin-question-category-errors')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('hides the election group with one election and the constituency group with none, keeping a stored election', () => {
    const target = render({
      mode: 'edit',
      category: { ...CATEGORY, election_ids: [EL_1] },
      answerTotal: 0,
      elections: [ELECTIONS[0]],
      constituencies: []
    });
    expect(legends(target)).not.toContain(`${Q}.fields.elections`);
    expect(legends(target)).not.toContain(`${Q}.fields.constituencies`);
    const hidden = [...target.querySelectorAll<HTMLInputElement>('input[type="hidden"][name="election_ids"]')];
    expect(hidden.map((element) => element.value)).toEqual([EL_1]);
  });

  it('for a stored category: its values, the read-only external id and the version', async () => {
    const target = render({ mode: 'edit', category: CATEGORY, answerTotal: 4 });
    expect(input(target, 'admin-question-category-name-en').value).toBe('Economy');
    expect(input(target, 'admin-question-category-name-fi').value).toBe('Talous');
    expect(input(target, 'admin-question-category-name-sv').value).toBe('');
    expect(input(target, 'admin-question-category-short-name-en').value).toBe('Eco');
    const externalId = input(target, 'admin-question-category-external-id');
    expect(externalId.value).toBe('category-abcdefghij');
    expect(externalId.readOnly).toBe(true);
    expect(externalId.name).toBe('');
    expect((target.querySelector('input[name="expectedVersion"]') as HTMLInputElement).value).toBe(VERSION);
    function checked(name: string): Array<string> {
      return [...target.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)]
        .filter((box) => box.checked)
        .map((box) => box.value);
    }
    expect(checked('election_ids')).toEqual([EL_2]);
    expect(checked('constituency_ids')).toEqual([]);
    expect(checked('entity_type')).toEqual(['organization']);
    expect(checked('category_type')).toEqual(['opinion']);
    await expectNoAxeViolations(target);
  });

  it('after a refused save: the error summary above the fields, focused, the posted values and each field error', async () => {
    const target = render({
      form: {
        type: 'invalid',
        errors: [
          { field: 'name', code: 'nameMissing' },
          { field: 'info', code: 'tooLong' },
          { field: 'scope', code: 'unknownScope' }
        ],
        values: {
          name: { en: '', fi: 'Nimi' },
          short_name: {},
          info: { en: 'x' },
          category_type: 'info',
          election_ids: [],
          constituency_ids: [],
          entity_type: []
        }
      }
    });
    await settle();
    const summary = byTestId(target, 'admin-question-category-errors')!;
    expect(summary).not.toBeNull();
    expect(document.activeElement).toBe(summary);
    const links = [...summary.querySelectorAll('a')];
    expect(links.map((link) => link.textContent?.trim())).toEqual([
      `${Q}.category.errors.nameMissing{"language":"${lang('en')}"}`,
      `${Q}.category.errors.tooLong{"max":5000}`,
      `${Q}.category.errors.unknownScope`
    ]);
    const nameInput = input(target, 'admin-question-category-name-en');
    expect(links[0].getAttribute('href')).toBe(`#${nameInput.id}`);
    expect(summary.compareDocumentPosition(nameInput) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(input(target, 'admin-question-category-name-fi').value).toBe('Nimi');
    expect(target.querySelector<HTMLInputElement>('input[value="info"]')?.checked).toBe(true);
    expect(byTestId(target, 'admin-question-category-elections')?.textContent).toContain(
      `${Q}.category.errors.unknownScope`
    );
    links[0].click();
    expect(document.activeElement).toBe(nameInput);
    await expectNoAxeViolations(target);
  });

  it('after a save over a newer version: the conflict alert with Reload category, the newer version and Save category again', async () => {
    const current = { ...CATEGORY, updated_at: NEWER, name: { en: 'Changed' } };
    const target = render({ mode: 'edit', category: CATEGORY, answerTotal: 0, form: { type: 'changed', current } });
    const banner = byTestId(target, 'admin-question-category-conflict')!;
    expect(banner.getAttribute('role')).toBe('alert');
    expect(banner.textContent).toContain(`${Q}.category.conflict`);
    expect(byTestId(target, 'admin-question-category-save')?.textContent?.trim()).toBe(`${Q}.category.saveAgain`);
    expect((target.querySelector('input[name="expectedVersion"]') as HTMLInputElement).value).toBe(NEWER);
    expect(input(target, 'admin-question-category-name-en').value).toBe('Economy');
    const reload = byTestId(banner, 'admin-question-category-reload')!;
    expect(reload.textContent?.trim()).toBe(`${Q}.category.reload`);
    await expectNoAxeViolations(target);
    reload.click();
    expect(mocks.invalidateAll).toHaveBeenCalledTimes(1);
  });

  it('shows no conflict once the page shows the version the refusal named', () => {
    const target = render({
      mode: 'edit',
      category: { ...CATEGORY, updated_at: NEWER },
      form: { type: 'changed', current: { ...CATEGORY, updated_at: NEWER } }
    });
    expect(byTestId(target, 'admin-question-category-conflict')).toBeNull();
    expect(byTestId(target, 'admin-question-category-save')?.textContent?.trim()).toBe(`${Q}.category.save`);
  });

  it('shows any other refusal as not saved', () => {
    const target = render({ form: { type: 'error', error: 'Internal server error' } });
    const alert = byTestId(target, 'admin-question-category-refused');
    expect(alert?.getAttribute('role')).toBe('alert');
    expect(alert?.textContent).toContain(`${Q}.errors.writeFailed`);
  });

  it('submits without asking when the type is unchanged, keeping the inputs', async () => {
    render({ mode: 'edit', category: CATEGORY, answerTotal: 4 });
    const update = vi.fn(async () => undefined);
    const { cancelled, after } = await submit();
    expect(cancelled).toBe(false);
    await after?.({ update });
    expect(update).toHaveBeenCalledWith({ reset: false });
  });

  it('asks before changing the type of an answered category, naming the total; Cancel sends nothing, Change type submits', async () => {
    const target = render({ mode: 'edit', category: CATEGORY, answerTotal: 4 });
    target.querySelector<HTMLInputElement>('input[value="info"]')!.click();
    flushSync();
    const first = await submit();
    expect(first.cancelled).toBe(true);
    await settle();
    const dialog = openDialog();
    expect(dialog?.textContent).toContain(`${Q}.category.typeChangeTitle{"category":"Economy"}`);
    expect(dialog?.textContent).toContain(`${Q}.category.typeChangeBody{"total":4}`);
    const confirm = byTestId(dialog!, 'admin-question-category-type-change-confirm')!;
    expect(confirm.textContent?.trim()).toBe(`${Q}.category.typeChangeConfirm`);
    await expectNoAxeViolations(document.body);

    const cancel = [...dialog!.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'common.cancel'
    )!;
    cancel.click();
    await settle();
    expect(openDialog()).toBeUndefined();
    expect(requestSubmit).not.toHaveBeenCalled();

    expect((await submit()).cancelled).toBe(true);
    await settle();
    byTestId(openDialog()!, 'admin-question-category-type-change-confirm')!.click();
    await settle();
    expect(requestSubmit).toHaveBeenCalledTimes(1);
    const second = await submit();
    expect(second.cancelled).toBe(false);
    expect((await submit()).cancelled).toBe(true);
  });

  it('asks with the unknown-count sentence when the answers could not be counted', async () => {
    const target = render({ mode: 'edit', category: CATEGORY, answerTotal: null });
    target.querySelector<HTMLInputElement>('input[value="info"]')!.click();
    flushSync();
    expect((await submit()).cancelled).toBe(true);
    await settle();
    expect(openDialog()?.textContent).toContain(`${Q}.category.typeChangeBodyUnknown`);
  });

  it('does not ask when the category has no answers, nor for a new category', async () => {
    const edit = render({ mode: 'edit', category: CATEGORY, answerTotal: 0 });
    edit.querySelector<HTMLInputElement>('input[value="info"]')!.click();
    flushSync();
    expect((await submit()).cancelled).toBe(false);
    const created = render();
    created.querySelector<HTMLInputElement>('input[value="info"]')!.click();
    flushSync();
    expect((await submit()).cancelled).toBe(false);
  });
});
