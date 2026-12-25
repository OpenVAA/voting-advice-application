/**
 * `CategoryForm.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters: the two sections with a localized name, short name and description per project locale, the type with Opinion first and default, the scope groups, the read-only external id and the version when editing; the error summary and field errors after a refused save; the conflict banner with Reload category, the newer version and Save category again; the type-change confirmation before a save that changes an answered category's type, and when the server asks for it, posting `confirmed` once confirmed; a published category's not-ready refusal naming what is missing; the save row with Cancel, an idle Save category on an unchanged form and the messages above it; and no axe violation in each state.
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
  getRoute: { current: (route: string) => `/route/${route}` },
  get locale() {
    return 'en';
  }
};

const mocks = vi.hoisted(() => ({
  refreshAll: vi.fn(async () => undefined),
  goto: vi.fn(async (_url: unknown) => undefined),
  /** The callbacks the form registered with `beforeNavigate`. */
  navigationGuards: [] as Array<(navigation: unknown) => void>,
  /** The enhance callback of the form, and the form. */
  enhanced: [] as Array<{ form: HTMLFormElement; submit: (input: unknown) => unknown }>
}));

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, darkMode: false }) }));
vi.mock('$app/navigation', () => ({
  beforeNavigate: (guard: (navigation: unknown) => void) => mocks.navigationGuards.push(guard),
  goto: mocks.goto,
  refreshAll: mocks.refreshAll
}));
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
  mocks.navigationGuards.length = 0;
  mocks.refreshAll.mockClear();
  mocks.goto.mockClear();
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
async function submit(): Promise<{
  cancelled: boolean;
  after?: (input: { update: () => Promise<void>; result: { type: string } }) => unknown;
}> {
  const entry = mocks.enhanced.at(-1)!;
  let cancelled = false;
  const after = (await entry.submit({
    cancel: () => (cancelled = true),
    formElement: entry.form,
    formData: new FormData(entry.form)
  })) as ((input: { update: () => Promise<void>; result: { type: string } }) => unknown) | undefined;
  return { cancelled, after };
}

function row(root: ParentNode): HTMLElement {
  return root.querySelector<HTMLElement>('[role="group"][aria-label="adminApp.components.formActions.label"]')!;
}

async function typeInto(element: HTMLInputElement | HTMLTextAreaElement, value: string): Promise<void> {
  element.value = value;
  element.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
}

function openDialog(): HTMLDialogElement | undefined {
  return [...document.querySelectorAll('dialog')].find((element) => element.open);
}

function guard(): (navigation: unknown) => void {
  expect(mocks.navigationGuards).toHaveLength(1);
  return mocks.navigationGuards[0];
}

function unload(): boolean {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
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

  it('after a refused save: the error summary in the save row, focused, the posted values and each field error', async () => {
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
    expect(row(target).contains(summary)).toBe(true);
    expect(summary.querySelector('button')).toBeNull();
    expect(
      summary.compareDocumentPosition(byTestId(target, 'admin-question-category-save')!) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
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
    expect(banner.textContent).toContain('adminApp.components.editorForm.conflict');
    expect(byTestId(target, 'admin-question-category-save')?.textContent?.trim()).toBe(`${Q}.category.saveAgain`);
    expect((target.querySelector('input[name="expectedVersion"]') as HTMLInputElement).value).toBe(NEWER);
    expect(input(target, 'admin-question-category-name-en').value).toBe('Economy');
    const reload = byTestId(banner, 'admin-question-category-reload')!;
    expect(reload.textContent?.trim()).toBe('adminApp.components.editorForm.reload');
    await expectNoAxeViolations(target);
    reload.click();
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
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
    await after?.({ update, result: { type: 'failure' } });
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
    const form = mocks.enhanced.at(-1)!.form;
    expect(new FormData(form).get('saveConfirmed')).toBe('true');
    const second = await submit();
    expect(second.cancelled).toBe(false);
    await settle();
    expect(new FormData(form).get('saveConfirmed')).toBeNull();
    expect((await submit()).cancelled).toBe(true);
  });

  it("opens the confirmation when the server asks for it, naming the server's total, and posts confirmed", async () => {
    render({ mode: 'edit', category: CATEGORY, answerTotal: 0, form: { type: 'confirm', total: 7 } });
    await settle();
    const dialog = openDialog();
    expect(dialog?.textContent).toContain(`${Q}.category.typeChangeBody{"total":7}`);
    byTestId(dialog!, 'admin-question-category-type-change-confirm')!.click();
    await settle();
    expect(requestSubmit).toHaveBeenCalledTimes(1);
    expect(new FormData(mocks.enhanced.at(-1)!.form).get('saveConfirmed')).toBe('true');
  });

  it('says what a published category, and the questions in it, lack when a save would leave it not ready', async () => {
    const target = render({
      mode: 'edit',
      category: { ...CATEGORY, draft: false },
      form: {
        type: 'notReady',
        reasons: [
          { code: 'nameMissing', locales: ['sv'] },
          { code: 'questionsNotReady', questionIds: ['q1'] }
        ],
        questionNames: { q1: { en: 'Taxes' } }
      }
    });
    const alert = byTestId(target, 'admin-question-category-refused');
    expect(alert?.getAttribute('role')).toBe('alert');
    const reasons = new Intl.ListFormat('en', { type: 'conjunction' }).format([
      t(`${Q}.readiness.nameMissing`, { languages: lang('sv') }),
      t(`${Q}.readiness.questionsNotReady`, { questions: 'Taxes' })
    ]);
    expect(alert?.textContent).toContain(t(`${Q}.category.notReady`, { reasons }));
    await expectNoAxeViolations(target);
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

describe('CategoryForm — save row', () => {
  const UNCHANGED = 'adminApp.components.formActions.unchanged';

  function save(root: ParentNode): HTMLElement {
    return byTestId(root, 'admin-question-category-save')!;
  }

  function expectIdle(button: HTMLElement): void {
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.hasAttribute('disabled')).toBe(false);
    const reason = document.getElementById(button.getAttribute('aria-describedby')?.split(' ')[0] ?? '');
    expect(reason?.textContent?.trim()).toBe(UNCHANGED);
  }

  function renderEdit(props: Partial<CategoryFormProps> = {}): HTMLElement {
    return render({ mode: 'edit', category: CATEGORY, answerTotal: 0, ...props });
  }

  it('is the last child of the form, with Cancel before Save category', () => {
    const target = renderEdit();
    const form = byTestId(target, 'admin-question-category-form')!;
    expect(form.lastElementChild).toBe(row(target));
    const cancel = byTestId(target, 'admin-question-category-cancel')!;
    expect(cancel.tagName).toBe('BUTTON');
    expect(cancel.getAttribute('href')).toBeNull();
    expect(cancel.textContent?.trim()).toBe('common.cancel');
    expect(cancel.compareDocumentPosition(save(target)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(row(target).contains(save(target))).toBe(true);
  });

  it('keeps Save category idle with its reason while the stored category is unchanged, and a press submits nothing', async () => {
    const target = renderEdit();
    await settle();
    expectIdle(save(target));
    const submitted = vi.fn((event: Event) => event.preventDefault());
    byTestId(target, 'admin-question-category-form')!.addEventListener('submit', submitted);
    save(target).click();
    await settle();
    expect(submitted).not.toHaveBeenCalled();

    const name = input(target, 'admin-question-category-name-en');
    await typeInto(name, 'Economy and work');
    expect(save(target).getAttribute('aria-disabled')).toBeNull();
    expect(target.textContent).not.toContain(UNCHANGED);
    await typeInto(name, 'Economy');
    expectIdle(save(target));
    await expectNoAxeViolations(target);
  });

  it('keeps Save category idle on a new category until a name is entered', async () => {
    const target = render();
    await settle();
    expectIdle(save(target));
    await typeInto(input(target, 'admin-question-category-name-en'), 'Economy');
    expect(save(target).getAttribute('aria-disabled')).toBeNull();
  });

  it('sees a scope change once the form has rendered it, and an undone one as no change', async () => {
    const target = renderEdit();
    await settle();
    const box = target.querySelector<HTMLInputElement>(`input[name="election_ids"][value="${EL_1}"]`)!;
    box.click();
    await settle();
    expect(save(target).getAttribute('aria-disabled')).toBeNull();
    box.click();
    await settle();
    expectIdle(save(target));
  });

  it('enables Save category again after a save over a newer version, with the conflict banner in the row, not dismissible', async () => {
    const current = { ...CATEGORY, updated_at: NEWER };
    const target = renderEdit({ form: { type: 'changed', current } });
    await settle();
    expect(save(target).textContent?.trim()).toBe(`${Q}.category.saveAgain`);
    expect(save(target).getAttribute('aria-disabled')).toBeNull();
    const conflict = byTestId(target, 'admin-question-category-conflict')!;
    expect(row(target).contains(conflict)).toBe(true);
    expect(byTestId(target, 'admin-question-category-conflict-dismiss')).toBeNull();
  });

  it('shows the status above Save category as a dismissible copy that returns focus to Save category', async () => {
    const target = renderEdit({ status: { message: 'Saved it', key: 1 } });
    const status = byTestId(target, 'admin-question-category-status')!;
    expect(row(target).contains(status)).toBe(true);
    expect(status.getAttribute('role')).toBeNull();
    expect(status.textContent?.trim()).toBe('Saved it');
    expect(status.compareDocumentPosition(save(target)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    byTestId(target, 'admin-question-category-status-dismiss')!.click();
    await settle();
    expect(status.textContent?.trim()).toBe('');
    expect(document.activeElement).toBe(save(target));
  });

  it('shows a write failure in the row above Save category, dismissible', async () => {
    const target = renderEdit({ form: { type: 'error', error: 'Internal server error' } });
    const refused = byTestId(target, 'admin-question-category-refused')!;
    expect(row(target).contains(refused)).toBe(true);
    byTestId(target, 'admin-question-category-refused-dismiss')!.click();
    await settle();
    expect(refused.textContent?.trim()).toBe('');
    expect(document.activeElement).toBe(save(target));
  });
});

describe('CategoryForm — leave guard', () => {
  const L = 'adminApp.components.editorForm.leave';

  function cancelOf(dialog: HTMLDialogElement): HTMLButtonElement {
    return [...dialog.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'common.cancel')!;
  }

  function renderEdit(): HTMLElement {
    return render({ mode: 'edit', category: CATEGORY, answerTotal: 0 });
  }

  it('holds a navigation away from unsaved changes in a danger dialog; Cancel keeps them and focuses Save, and confirming leaves', async () => {
    const target = renderEdit();
    await settle();
    const hold = guard();
    const away = new URL('/admin/questions', window.location.href);
    const cancelled = vi.fn();
    hold({ type: 'link', to: { url: away }, cancel: cancelled });
    expect(cancelled).not.toHaveBeenCalled();

    const name = input(target, 'admin-question-category-name-en');
    await typeInto(name, 'Economy and work');
    hold({ type: 'link', to: { url: away }, cancel: cancelled });
    await settle();
    expect(cancelled).toHaveBeenCalledTimes(1);
    let dialog = openDialog()!;
    expect(dialog.textContent).toContain(`${L}.title`);
    expect(dialog.textContent).toContain(`${L}.body`);
    await expectNoAxeViolations(document.body);
    cancelOf(dialog).click();
    await settle();
    expect(openDialog()).toBeUndefined();
    expect(document.activeElement).toBe(byTestId(target, 'admin-question-category-save'));
    expect(name.value).toBe('Economy and work');
    expect(mocks.goto).not.toHaveBeenCalled();

    hold({ type: 'link', to: { url: away }, cancel: cancelled });
    await settle();
    dialog = openDialog()!;
    const confirm = byTestId(dialog, 'admin-question-category-leave-confirm')!;
    expect(confirm.textContent?.trim()).toBe(`${L}.confirm`);
    confirm.click();
    await settle();
    expect(mocks.goto).toHaveBeenCalledTimes(1);
    expect(String(mocks.goto.mock.calls[0][0])).toBe(away.href);
    const after = vi.fn();
    hold({ type: 'link', to: { url: away }, cancel: after });
    expect(after).not.toHaveBeenCalled();
  });

  it('does not hold a clean form nor a navigation while a save is pending', async () => {
    const target = renderEdit();
    await settle();
    const hold = guard();
    const away = new URL('/admin/questions', window.location.href);
    const cancelled = vi.fn();
    hold({ type: 'link', to: { url: away }, cancel: cancelled });
    await typeInto(input(target, 'admin-question-category-name-en'), 'Economy and work');
    const { cancelled: stopped } = await submit();
    expect(stopped).toBe(false);
    hold({ type: 'goto', to: { url: away }, cancel: cancelled });
    expect(cancelled).not.toHaveBeenCalled();
    expect(openDialog()).toBeUndefined();
  });

  it('asks the browser before an unload only while the form is dirty', async () => {
    const target = renderEdit();
    await settle();
    expect(unload()).toBe(false);
    const name = input(target, 'admin-question-category-name-en');
    await typeInto(name, 'Economy and work');
    expect(unload()).toBe(true);
    await typeInto(name, 'Economy');
    expect(unload()).toBe(false);
  });

  it('Cancel returns to the questions list without the leave dialog, even with unsaved changes', async () => {
    const target = renderEdit();
    await settle();
    await typeInto(input(target, 'admin-question-category-name-en'), 'Economy and work');
    byTestId(target, 'admin-question-category-cancel')!.click();
    await settle();
    expect(mocks.goto).toHaveBeenCalledTimes(1);
    expect(String(mocks.goto.mock.calls[0][0])).toBe(new URL('/route/AdminAppQuestions', window.location.href).href);
    const cancelled = vi.fn();
    guard()({
      type: 'goto',
      to: { url: new URL('/route/AdminAppQuestions', window.location.href) },
      cancel: cancelled
    });
    expect(cancelled).not.toHaveBeenCalled();
    expect(openDialog()).toBeUndefined();
  });
});
