/**
 * `QuestionForm.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters: the new and the edit form with the summary band, the live note and the answered-type note; the missing-translation lines and the Before-publishing line as the admin types; the type switch keeping typed choices and seeding two for a new choice question; the category options, the scope line and the outside-scope warning; the browser validation with the error summary; a published question's not-ready refusal in the error summary, linked to the fields it names, and its Before-publishing line saying what a save needs; the semantic-change confirmation before a save that changes what stored answers mean, also on the server's `confirm` reply; the conflict banner with Reload question and Save question again; one banner per refusal; the leave guard and the browser's unload prompt while the form is dirty; the save row with Cancel, shown from the first change, and the status, refusals, conflict banner and error summary above it; and no axe violation in each state.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { mockLayout, press } from '#lib/admin/components/popup/popup.testUtils.ts';
import { questionRefusalKey } from '#lib/admin/questions/questionRefusals.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { fakeAdminCommands } from '#lib/testing/fakeCommands.testUtils.ts';
import { offeredOptions, pickOption } from '#lib/testing/selectMultiple.testUtils.ts';
import type * as AppShared from '@openvaa/app-shared';
import type { AdminQuestionCategoryRow, AdminQuestionEditorRow } from '@openvaa/app-shared';
import type { QuestionRefusal } from '#lib/admin/questions/questionRefusals.ts';
import type { QuestionFormProps } from './QuestionForm.type';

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
  },
  getRoute: { current: (route: string) => `/route/${route}` }
};

const mocks = vi.hoisted(() => ({
  goto: vi.fn(async (_url: unknown, _options?: unknown) => undefined),
  refreshAll: vi.fn(async () => undefined),
  /** The callbacks the form registered with `beforeNavigate`. */
  navigationGuards: [] as Array<(navigation: unknown) => void>,
  runCommand: vi.fn(async (_name: string, _payload: unknown): Promise<unknown> => undefined),
  track: vi.fn()
}));

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/admin/index.ts', () => ({
  getAdminContext: () => ({ ...context, track: mocks.track, commands: fakeAdminCommands(mocks.runCommand) })
}));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, darkMode: false }) }));
vi.mock('$app/navigation', () => ({
  beforeNavigate: (guard: (navigation: unknown) => void) => mocks.navigationGuards.push(guard),
  goto: mocks.goto,
  refreshAll: mocks.refreshAll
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

const { default: QuestionForm } = await import('./QuestionForm.svelte');
const { QUESTION_TYPE_KEYS } = await import('#lib/admin/questions/labels.ts');

const VERSION = '2026-12-14T10:00:00.123456+00:00';
const NEWER = '2026-12-14T10:05:00.654321+00:00';
const EL_1 = '00000000-0000-4000-8000-0000000000e1';
const EL_2 = '00000000-0000-4000-8000-0000000000e2';
const CO_1 = '00000000-0000-4000-8000-0000000000c1';
const CAT_OPINION = '00000000-0000-4000-8000-0000000000a1';
const CAT_INFO = '00000000-0000-4000-8000-0000000000a2';
const QUESTION_ID = '00000000-0000-4000-8000-0000000000b1';

const ELECTIONS = [
  { id: EL_1, name: 'Election one' },
  { id: EL_2, name: 'Election two' }
];
const CONSTITUENCIES = [{ id: CO_1, name: 'North' }];

const CATEGORIES: Array<AdminQuestionCategoryRow> = [
  {
    id: CAT_OPINION,
    external_id: 'category-opinion',
    name: { en: 'Economy', fi: 'Talous', sv: 'Ekonomi' },
    short_name: null,
    info: null,
    election_ids: [EL_1],
    constituency_ids: null,
    entity_type: null,
    sort_order: 1,
    draft: false,
    updated_at: VERSION,
    category_type: 'opinion'
  },
  {
    id: CAT_INFO,
    external_id: 'category-info',
    name: { en: 'Background' },
    short_name: null,
    info: null,
    election_ids: null,
    constituency_ids: null,
    entity_type: null,
    sort_order: 2,
    draft: true,
    updated_at: VERSION,
    category_type: 'info'
  }
];

const QUESTION: AdminQuestionEditorRow = {
  id: QUESTION_ID,
  external_id: 'question-abcdefghij',
  name: { en: 'Taxes should rise', fi: 'Veroja nostettava', sv: 'Skatter höjas' },
  short_name: null,
  info: null,
  election_ids: null,
  constituency_ids: null,
  entity_type: null,
  sort_order: 1,
  draft: false,
  updated_at: VERSION,
  category_id: CAT_OPINION,
  type: 'singleChoiceOrdinal',
  choices: [
    { id: '1', label: { en: 'Disagree', fi: 'Eri mieltä', sv: 'Av annan åsikt' }, normalizableValue: 1 },
    { id: '2', label: { en: 'Agree', fi: 'Samaa mieltä', sv: 'Av samma åsikt' }, normalizableValue: 2 }
  ],
  custom_data: null,
  allow_open: true,
  required: true
};

const COUNTS = { candidates: 3, organizations: 0 };

const Q = 'adminApp.questions';
const E = `${Q}.editor`;

let teardown: Array<() => void> = [];
let restoreDialogs: () => void;
let restoreRequestSubmit: () => void;
const requestSubmit = vi.fn();
const onreload = vi.fn();

beforeAll(() => {
  mockLayout();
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
  mocks.track.mockClear();
  mocks.runCommand.mockClear();
  mocks.navigationGuards.length = 0;
  mocks.refreshAll.mockClear();
  mocks.goto.mockClear();
  requestSubmit.mockClear();
  onreload.mockClear();
});

/** Unfold the errors of a summary. */
function openErrors(summary: HTMLElement): void {
  byTestId(summary, 'admin-error-summary-toggle')!.click();
  flushSync();
}

function render(props: Partial<QuestionFormProps> = {}): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(QuestionForm, {
    target,
    props: {
      mode: 'new',
      question: null,
      categories: CATEGORIES,
      counts: null,
      scaleQuestions: [],
      initialCategoryId: null,
      elections: ELECTIONS,
      constituencies: CONSTITUENCIES,
      form: null,
      onreload,
      ...props
    } as QuestionFormProps
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function renderEdit(props: Partial<QuestionFormProps> = {}): HTMLElement {
  return render({ mode: 'edit', question: QUESTION, counts: COUNTS, ...props });
}

function byTestId(root: ParentNode, testId: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

function field<TElement extends HTMLElement = HTMLInputElement>(root: ParentNode, testId: string): TElement {
  return byTestId(root, testId) as TElement;
}

function choiceCard(root: ParentNode, id: string | number): HTMLElement {
  return root.querySelector<HTMLElement>(`[data-testid="admin-question-editor-choice"][data-choice-id="${id}"]`)!;
}

/** The missing-translation line of the field whose default-locale input is given. */
function missingLineOf(input: HTMLElement): HTMLElement | null {
  return document.getElementById(input.id.replace(/-en$/, '-missing'));
}

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await tick();
    await Promise.resolve();
  }
  flushSync();
}

async function typeInto(input: HTMLInputElement | HTMLTextAreaElement, value: string): Promise<void> {
  input.value = value;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
}

/** Choose an option as a browser does: `input`, then, after the page has reacted to it, `change`. */
async function choose(select: HTMLSelectElement, value: string): Promise<void> {
  select.value = value;
  select.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
  select.dispatchEvent(new Event('change', { bubbles: true }));
  await settle();
}

/** Submit the form of the page's last editor; answers what its Command was given, or nothing when the form stopped the submit. */
async function submit(): Promise<Record<string, unknown> | undefined> {
  mocks.runCommand.mockClear();
  [...document.querySelectorAll('form[data-testid="admin-question-editor-form"]')]
    .at(-1)!
    .dispatchEvent(new SubmitEvent('submit', { cancelable: true, bubbles: true }));
  await settle();
  return mocks.runCommand.mock.calls[0]?.[1] as Record<string, unknown> | undefined;
}

function openDialog(): HTMLDialogElement | undefined {
  return [...document.querySelectorAll('dialog')].find((element) => element.open);
}

function cancelOf(dialog: HTMLDialogElement): HTMLButtonElement {
  return [...dialog.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'common.cancel')!;
}

function saveButton(root: ParentNode): HTMLElement {
  return byTestId(root, 'admin-question-editor-save')!;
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

describe('QuestionForm — new and edit', () => {
  it('for a new question: no summary band, the type and category placeholders, no panel, Add question, both checkboxes on', async () => {
    const target = render();
    const form = byTestId(target, 'admin-question-editor-form') as HTMLFormElement;
    expect(form.tagName).toBe('FORM');
    expect([...form.querySelectorAll('[role="tab"]')].map((tab) => tab.textContent?.trim())).toEqual([
      `${E}.sections.text`,
      `${E}.sections.answers`,
      `${E}.sections.scope`,
      `${E}.sections.settings`
    ]);
    // One part is shown at a time; the others stay in the form, so their fields are sent.
    expect(
      ['text', 'answers', 'scope', 'settings'].map(
        (part) => byTestId(form, `admin-question-editor-panel-${part}`)?.hidden
      )
    ).toEqual([false, true, true, true]);
    expect(byTestId(target, 'admin-question-editor-summary')).toBeNull();
    expect(byTestId(target, 'admin-question-editor-live-note')).toBeNull();
    for (const prefix of ['name', 'short-name', 'info'])
      for (const code of LOCALES) expect(field(target, `admin-question-editor-${prefix}-${code}`)).not.toBeNull();
    expect(field(target, 'admin-question-editor-name-en').tagName).toBe('TEXTAREA');
    expect(field<HTMLTextAreaElement>(target, 'admin-question-editor-name-en').required).toBe(true);
    const type = field<HTMLSelectElement>(target, 'admin-question-editor-type');
    expect(type.value).toBe('');
    expect(type.options[0].textContent?.trim()).toBe(`${E}.fields.typePlaceholder`);
    expect([...type.options].slice(1).map((option) => option.value)).toEqual(Object.keys(QUESTION_TYPE_KEYS));
    expect(byTestId(target, 'admin-question-editor-choices')).toBeNull();
    expect(target.textContent).not.toContain(`${E}.settings.legend`);
    const category = field<HTMLSelectElement>(target, 'admin-question-editor-category');
    expect(category.value).toBe('');
    expect(category.options[0].textContent?.trim()).toBe(`${E}.fields.categoryPlaceholder`);
    expect(saveButton(target).textContent?.trim()).toBe(`${E}.create`);
    expect(saveButton(target).getAttribute('type')).toBe('submit');
    expect(target.querySelector<HTMLInputElement>('input[name="allowOpen"]')?.checked).toBe(true);
    expect(target.querySelector<HTMLInputElement>('input[name="required"]')?.checked).toBe(true);
    await expectNoAxeViolations(target);
  });

  it('for a new question in a category: the category preselected', () => {
    const target = render({ initialCategoryId: CAT_INFO });
    expect(field<HTMLSelectElement>(target, 'admin-question-editor-category').value).toBe(CAT_INFO);
  });

  it('for a published, answered question: the summary band, the live note, the answered-type note and Save question', async () => {
    const target = renderEdit();
    const band = byTestId(target, 'admin-question-editor-summary')!;
    expect(band.tagName).toBe('DL');
    expect(band.textContent).toContain(`${E}.summary.status`);
    expect(band.textContent).toContain(`${Q}.status.visible`);
    expect(byTestId(band, 'admin-question-editor-answer-counts')?.textContent?.trim()).toBe(
      `${E}.summary.answerCounts{"candidates":3,"parties":0}`
    );
    expect(band.textContent).toContain('question-abcdefghij');
    expect(band.textContent).toContain(`${Q}.fields.externalIdHint`);
    expect(byTestId(target, 'admin-question-editor-live-note')?.textContent).toContain(`${E}.liveNote`);
    expect(target.textContent).toContain(`${E}.typeAnsweredHint{"total":3}`);
    expect(target.textContent).toContain(`${E}.typeHints.singleChoiceOrdinal`);
    expect(field<HTMLSelectElement>(target, 'admin-question-editor-type').value).toBe('singleChoiceOrdinal');
    expect(field<HTMLTextAreaElement>(target, 'admin-question-editor-name-fi').value).toBe('Veroja nostettava');
    expect(target.querySelectorAll('[data-testid="admin-question-editor-choice"]')).toHaveLength(2);
    expect(saveButton(target).textContent?.trim()).toBe(`${E}.save`);
    expect(byTestId(target, 'admin-question-editor-readiness')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('with unreadable counts: Not available in the band and the unknown-count type note', () => {
    const target = renderEdit({ counts: null });
    expect(byTestId(target, 'admin-question-editor-answer-counts')?.textContent?.trim()).toBe(
      `${Q}.answers.unavailable`
    );
    expect(target.textContent).toContain(`${E}.typeAnsweredHintUnknown`);
  });

  it('for a draft question with missing translations: the draft status, no live note, the missing and readiness lines', async () => {
    const target = renderEdit({
      question: { ...QUESTION, draft: true, name: { en: 'Taxes', fi: 'Verot' }, info: { en: 'Some background' } },
      counts: { candidates: 0, organizations: 0 }
    });
    expect(byTestId(target, 'admin-question-editor-summary')?.textContent).toContain(`${Q}.status.draft`);
    expect(byTestId(target, 'admin-question-editor-live-note')).toBeNull();
    expect(missingLineOf(field(target, 'admin-question-editor-name-en'))?.textContent?.trim()).toBe(
      `${E}.translations.missing{"languages":"${lang('sv')}"}`
    );
    expect(missingLineOf(field(target, 'admin-question-editor-info-en'))?.textContent?.trim()).toBe(
      `${E}.translations.missing{"languages":"${lang('fi')} and ${lang('sv')}"}`
    );
    expect(byTestId(target, 'admin-question-editor-readiness')?.textContent).toContain(`${Q}.readiness.notReady`);
    expect(target.textContent).not.toContain(`${E}.typeAnsweredHint`);
    await expectNoAxeViolations(target);
  });

  it('focuses Save question when mounted after a save', async () => {
    const target = renderEdit({ form: { type: 'saved', version: NEWER, movedTo: null, sharedCount: 0 } });
    await settle();
    expect(document.activeElement).toBe(saveButton(target));
  });
});

describe('QuestionForm — live lines', () => {
  it('lists the missing languages of the question as the admin types, and the Before-publishing line, until every locale is filled', async () => {
    const target = render();
    const en = field<HTMLTextAreaElement>(target, 'admin-question-editor-name-en');
    await typeInto(en, 'Taxes');
    await typeInto(field(target, 'admin-question-editor-name-fi'), 'Verot');
    expect(missingLineOf(en)?.textContent?.trim()).toBe(`${E}.translations.missing{"languages":"${lang('sv')}"}`);
    const nameField = en.closest('fieldset')!;
    expect(nameField.getAttribute('aria-describedby')?.split(' ')).toContain(missingLineOf(en)!.id);
    const readiness = byTestId(target, 'admin-question-editor-readiness')?.textContent ?? '';
    expect(readiness).toContain(`${Q}.readiness.notReady`);
    expect(readiness).toContain(`${Q}.readiness.nameMissing`);
    expect(readiness).toContain(lang('sv'));
    expect(readiness).not.toContain(lang('fi'));
    await typeInto(field(target, 'admin-question-editor-name-sv'), 'Skatter');
    expect(missingLineOf(en)).toBeNull();
    expect(nameField.getAttribute('aria-describedby') ?? '').not.toContain('-missing');
    expect(byTestId(target, 'admin-question-editor-readiness')).toBeNull();
  });

  it('shows no missing line for a short name until one locale has text', async () => {
    const target = render();
    const en = field(target, 'admin-question-editor-short-name-en');
    expect(missingLineOf(en)).toBeNull();
    await typeInto(en, 'Taxes');
    expect(missingLineOf(en)?.textContent?.trim()).toBe(
      `${E}.translations.missing{"languages":"${lang('fi')} and ${lang('sv')}"}`
    );
    await typeInto(en, '');
    expect(missingLineOf(en)).toBeNull();
  });

  it('says in the field of a choice text that it is missing', async () => {
    const target = renderEdit();
    const card = choiceCard(target, 1);
    const swedish = field(card, 'admin-question-editor-choice-label-sv');
    await typeInto(swedish, '');
    expect(swedish.placeholder).toBe(`${E}.choices.missing`);
  });
});

describe('QuestionForm — type and category', () => {
  it('keeps the typed choices across a switch to a non-choice type and back', async () => {
    const target = renderEdit();
    await typeInto(field(choiceCard(target, 1), 'admin-question-editor-choice-label-en'), 'Strongly disagree');
    const type = field<HTMLSelectElement>(target, 'admin-question-editor-type');
    await choose(type, 'text');
    expect(byTestId(target, 'admin-question-editor-choices')).toBeNull();
    expect(target.textContent).toContain(`${E}.settings.legend`);
    expect(target.textContent).toContain(`${E}.typeHints.text`);
    await choose(type, 'singleChoiceOrdinal');
    expect(target.querySelectorAll('[data-testid="admin-question-editor-choice"]')).toHaveLength(2);
    expect(field<HTMLInputElement>(choiceCard(target, 1), 'admin-question-editor-choice-label-en').value).toBe(
      'Strongly disagree'
    );
  });

  it('seeds two empty choices when a non-choice type becomes a choice type', async () => {
    const target = render();
    const type = field<HTMLSelectElement>(target, 'admin-question-editor-type');
    await choose(type, 'number');
    expect(byTestId(target, 'admin-question-editor-setting-min')).not.toBeNull();
    await choose(type, 'singleChoiceCategorical');
    const cards = [...target.querySelectorAll<HTMLElement>('[data-testid="admin-question-editor-choice"]')];
    expect(cards).toHaveLength(2);
    for (const card of cards) {
      expect(card.dataset.choiceId).toMatch(/^choice-[0-9a-z]{6}$/);
      expect(field<HTMLInputElement>(card, 'admin-question-editor-choice-label-en').value).toBe('');
    }
    expect(byTestId(target, 'admin-question-editor-setting-min')).toBeNull();
  });

  it('shows ranking limits beside the choices of a preference-order question', async () => {
    const target = render();
    await choose(field<HTMLSelectElement>(target, 'admin-question-editor-type'), 'preferenceOrder');
    expect(target.querySelectorAll('[data-testid="admin-question-editor-choice"]')).toHaveLength(2);
    expect(byTestId(target, 'admin-question-editor-setting-maxSelections')).not.toBeNull();
  });

  it('names each category with its type, drafts marked, and follows the chosen category with the scope line and the filters it leaves', async () => {
    const target = render();
    const category = field<HTMLSelectElement>(target, 'admin-question-editor-category');
    expect([...category.options].slice(1).map((option) => option.textContent?.trim())).toEqual([
      `${E}.fields.categoryOption{"category":"Economy","type":"${Q}.categoryTypes.opinion"}`,
      `${E}.fields.categoryOptionDraft{"category":"Background","type":"${Q}.categoryTypes.info"}`
    ]);
    expect(byTestId(target, 'admin-question-editor-category-scope')).toBeNull();
    await choose(category, CAT_OPINION);
    expect(byTestId(target, 'admin-question-editor-category-scope')?.textContent?.trim()).toBe(
      `${E}.scope.categoryLimits{"scope":"Election one"}`
    );
    // The category names one election, so the question's filter has nothing to choose.
    const elections = byTestId(target, 'admin-question-editor-elections')!;
    expect(elections.querySelector('[role="combobox"]')).toBeNull();
    expect(elections.textContent).toContain('Election one');
    expect(elections.textContent).toContain(`${E}.scope.narrows`);
    await choose(category, CAT_INFO);
    expect(byTestId(target, 'admin-question-editor-category-scope')?.textContent?.trim()).toBe(
      `${E}.scope.categoryAll`
    );
    expect(offeredOptions(elections.querySelector<HTMLElement>('[role="combobox"]')!)).toEqual([
      'Election one',
      'Election two'
    ]);
  });

  it('takes away what a newly chosen category does not allow, and warns of what is stored outside the category', async () => {
    const target = render({ initialCategoryId: CAT_INFO });
    const category = field<HTMLSelectElement>(target, 'admin-question-editor-category');
    const elections = byTestId(target, 'admin-question-editor-elections')!;
    function posted(): Array<string> {
      return [...target.querySelectorAll<HTMLInputElement>('input[type="hidden"][name="election_ids"]')].map(
        ({ value }) => value
      );
    }
    await pickOption(elections.querySelector<HTMLElement>('[role="combobox"]')!, 'Election two');
    await settle();
    expect(posted()).toEqual([EL_2]);
    await choose(category, CAT_OPINION);
    expect(posted()).toEqual([]);
    expect(byTestId(target, 'admin-question-editor-scope-warning')).toBeNull();

    const stored = renderEdit({ question: { ...QUESTION, election_ids: [EL_2] } });
    expect(byTestId(stored, 'admin-question-editor-scope-warning')?.textContent).toContain(
      `${E}.scope.outside{"values":"Election two"}`
    );
  });
});

describe('QuestionForm — validation', () => {
  it('stops a submit with an empty default-locale name, shows the field errors and focuses the error summary', async () => {
    const target = render();
    expect(await submit()).toBeUndefined();
    const summary = byTestId(target, 'admin-question-editor-errors')!;
    expect(summary).not.toBeNull();
    expect(document.activeElement).toBe(summary);
    // The tab of each part with something to fix is marked.
    const marked = [...target.querySelectorAll('[role="tab"]')].filter((tab) =>
      tab.textContent?.includes('adminApp.components.sectionTabs.problem')
    );
    expect(marked.map((tab) => tab.textContent?.trim().split(/\s/)[0])).toContain(`${E}.sections.text`);
    openErrors(summary);
    const links = [...summary.querySelectorAll('a')];
    expect(links.map((link) => link.textContent?.trim())).toEqual([
      `${E}.errors.nameMissing{"language":"${lang('en')}"}`,
      `${E}.errors.typeMissing`,
      `${E}.errors.categoryMissing`
    ]);
    const name = field(target, 'admin-question-editor-name-en');
    expect(links[0].getAttribute('href')).toBe(`#${name.id}`);
    expect(links[1].getAttribute('href')).toBe(`#${field(target, 'admin-question-editor-type').id}`);
    expect(links[2].getAttribute('href')).toBe(`#${field(target, 'admin-question-editor-category').id}`);
    expect(target.textContent).toContain(`${E}.errors.typeMissing`);
    links[0].click();
    expect(document.activeElement).toBe(name);
    await expectNoAxeViolations(target);
  });

  it('says what a save of a published question needs in the Before-publishing line', async () => {
    const target = renderEdit();
    await typeInto(field(target, 'admin-question-editor-name-sv'), '');
    const readiness = byTestId(target, 'admin-question-editor-readiness')?.textContent ?? '';
    expect(readiness).toContain(`${Q}.readiness.notReadyToSave`);
    expect(readiness).not.toContain(`${Q}.readiness.notReady{`);
    expect(readiness).toContain(lang('sv'));
  });

  it('lists a not-ready refusal of a published question in the error summary, each reason linked to the field it names', async () => {
    const target = renderEdit({
      form: {
        type: 'notReady',
        reasons: [
          { code: 'nameMissing', locales: ['sv'] },
          { code: 'choiceLabelsMissing', locales: ['fi'] }
        ]
      }
    });
    await settle();
    const summary = byTestId(target, 'admin-question-editor-errors')!;
    openErrors(summary);
    const links = [...summary.querySelectorAll('a')];
    expect(links.map((link) => link.textContent?.trim())).toEqual([
      t(`${E}.notReady`, { reasons: t(`${Q}.readiness.nameMissing`, { languages: lang('sv') }) }),
      t(`${E}.notReady`, { reasons: t(`${Q}.readiness.choiceLabelsMissing`, { languages: lang('fi') }) })
    ]);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      `#${field(target, 'admin-question-editor-name-sv').id}`,
      `#${field(choiceCard(target, 1), 'admin-question-editor-choice-label-fi').id}`
    ]);
    expect(byTestId(target, 'admin-question-editor-refused')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('links a choice error and a setting error to their controls', async () => {
    const target = renderEdit({ counts: { candidates: 0, organizations: 0 } });
    const label = field(choiceCard(target, 2), 'admin-question-editor-choice-label-en');
    await typeInto(label, '');
    expect(await submit()).toBeUndefined();
    let links = [...byTestId(target, 'admin-question-editor-errors')!.querySelectorAll('a')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([`#${label.id}`]);

    await typeInto(label, 'Agree');
    await choose(field<HTMLSelectElement>(target, 'admin-question-editor-type'), 'number');
    const min = field(target, 'admin-question-editor-setting-min');
    await typeInto(min, '5');
    await typeInto(field(target, 'admin-question-editor-setting-max'), '1');
    expect(await submit()).toBeUndefined();
    links = [...byTestId(target, 'admin-question-editor-errors')!.querySelectorAll('a')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([`#${min.id}`]);
  });

  it('shows the server field errors and the posted values after a refused save', async () => {
    const target = render({
      form: {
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
          allowOpen: false,
          required: true,
          election_ids: null,
          constituency_ids: null,
          entity_type: null
        }
      }
    });
    await settle();
    const summary = byTestId(target, 'admin-question-editor-errors')!;
    expect(document.activeElement).toBe(summary);
    expect(summary.textContent).toContain(`${E}.errors.categoryMissing`);
    expect(field<HTMLTextAreaElement>(target, 'admin-question-editor-name-en').value).toBe('Posted');
    expect(field<HTMLSelectElement>(target, 'admin-question-editor-type').value).toBe('boolean');
    expect(target.querySelector<HTMLInputElement>('input[name="allowOpen"]')?.checked).toBe(false);
  });
});

describe('QuestionForm — semantic-change confirmation', () => {
  it('asks before a label change on an answered question, naming the counts and the change; Cancel focuses Save and sends nothing, Save changes submits confirmed', async () => {
    const target = renderEdit();
    await typeInto(field(choiceCard(target, 1), 'admin-question-editor-choice-label-en'), 'Strongly disagree');
    expect(await submit()).toBeUndefined();
    const dialog = openDialog()!;
    expect(dialog).toBeDefined();
    expect(dialog.textContent).toContain(`${E}.confirm.title`);
    expect(dialog.textContent).toContain(`${E}.confirm.counts{"candidates":3,"parties":0}`);
    expect(dialog.textContent).toContain(`${E}.confirm.listIntro`);
    expect(dialog.textContent).toContain(`${E}.changes.choiceLabel`);
    expect(dialog.textContent).toContain(`${E}.confirm.consequence`);
    const text = dialog.textContent!;
    const order = [
      `${E}.confirm.counts`,
      `${E}.confirm.listIntro`,
      `${E}.changes.choiceLabel`,
      `${E}.confirm.consequence`
    ].map((key) => text.indexOf(key));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    const confirm = byTestId(dialog, 'admin-question-editor-confirm')!;
    expect(confirm.textContent?.trim()).toBe(`${E}.confirm.confirm`);
    await expectNoAxeViolations(document.body);

    cancelOf(dialog).click();
    await settle();
    expect(openDialog()).toBeUndefined();
    expect(document.activeElement).toBe(saveButton(target));
    expect(requestSubmit).not.toHaveBeenCalled();

    expect(await submit()).toBeUndefined();
    byTestId(openDialog()!, 'admin-question-editor-confirm')!.click();
    await settle();
    expect(requestSubmit).toHaveBeenCalledTimes(1);
    mocks.runCommand.mockResolvedValueOnce({ type: 'failure', status: 400, data: { type: 'invalid', errors: [] } });
    expect(await submit()).toMatchObject({ id: QUESTION_ID, expectedVersion: VERSION, confirmed: true });
    expect(field(choiceCard(target, 1), 'admin-question-editor-choice-label-en').value).toBe('Strongly disagree');
    expect(await submit()).toBeUndefined();
  });

  it('asks with the unknown-count sentence when the answers could not be counted', async () => {
    const target = renderEdit({ counts: null });
    await typeInto(field(choiceCard(target, 1), 'admin-question-editor-choice-value'), '7');
    expect(await submit()).toBeUndefined();
    expect(openDialog()?.textContent).toContain(`${E}.confirm.countsUnknown`);
  });

  it('does not ask for a question without answers, nor for a short name', async () => {
    const unanswered = renderEdit({ counts: { candidates: 0, organizations: 0 } });
    await typeInto(field(choiceCard(unanswered, 1), 'admin-question-editor-choice-label-en'), 'Strongly disagree');
    expect(await submit()).toBeDefined();
    teardown.forEach((fn) => fn());
    teardown = [];
    mocks.navigationGuards.length = 0;

    const answered = renderEdit();
    await typeInto(field(answered, 'admin-question-editor-short-name-en'), 'Tax');
    expect(await submit()).toBeDefined();
    expect(openDialog()).toBeUndefined();
  });

  it('asks for a moved choice of an answered scale, which takes the value of its new place', async () => {
    const answered = renderEdit();
    byTestId(choiceCard(answered, 1), 'admin-question-editor-choice-actions')!.focus();
    await press('Enter');
    byTestId(document, 'admin-question-editor-choice-down')!.click();
    await settle();
    expect(await submit()).toBeUndefined();
    expect(openDialog()!.textContent).toContain('choiceValue');
  });

  it('asks for a new wording of an answered question', async () => {
    const target = renderEdit();
    await typeInto(field(target, 'admin-question-editor-name-en'), 'Taxes must rise');
    expect(await submit()).toBeUndefined();
    expect(openDialog()!.textContent).toContain('adminApp.questions.editor.changes.questionText');
  });

  it('does not ask when a choice label is filled in a locale whose stored text was empty', async () => {
    const target = renderEdit({
      question: {
        ...QUESTION,
        choices: [
          { id: '1', label: { en: 'Disagree', fi: 'Eri mieltä', sv: '' }, normalizableValue: 1 },
          { id: '2', label: { en: 'Agree', fi: 'Samaa mieltä' }, normalizableValue: 2 }
        ]
      }
    });
    await typeInto(field(choiceCard(target, 1), 'admin-question-editor-choice-label-sv'), 'Av annan åsikt');
    await typeInto(field(choiceCard(target, 2), 'admin-question-editor-choice-label-sv'), 'Av samma åsikt');
    expect(await submit()).toBeDefined();
    expect(openDialog()).toBeUndefined();
  });

  it('opens the confirmation with the server counts and changes after a confirm reply', async () => {
    renderEdit({
      form: {
        type: 'confirm',
        changes: [{ code: 'choiceAdded', count: 1 }],
        wording: ['name'],
        counts: { candidates: 5, organizations: 2 }
      }
    });
    await settle();
    const dialog = openDialog()!;
    expect(dialog).toBeDefined();
    expect(dialog.textContent).toContain(`${E}.confirm.counts{"candidates":5,"parties":2}`);
    expect(dialog.textContent).toContain(`${E}.changes.questionText`);
    expect(dialog.textContent).toContain(`${E}.changes.choiceAdded`);
    byTestId(dialog, 'admin-question-editor-confirm')!.click();
    await settle();
    expect(requestSubmit).toHaveBeenCalledTimes(1);
    expect(await submit()).toMatchObject({ confirmed: true });
  });
});

describe('QuestionForm — choices other questions have too', () => {
  const PEER = {
    id: '99999999-9999-4999-8999-999999999999',
    name: { en: 'Peer' },
    updated_at: '2026-02-02T00:00:00+00:00',
    choices: QUESTION.choices!.map((choice) => ({ ...choice, id: `p${choice.id}` })),
    answers: { candidates: 4, organizations: 1 }
  };

  async function editFor(answer: 'all' | 'this'): Promise<HTMLElement> {
    const target = renderEdit({ scaleQuestions: [PEER] });
    byTestId(target, 'admin-question-editor-choice-unlock')!.click();
    await settle();
    byTestId(document, `admin-question-editor-shared-${answer}`)!.click();
    await settle();
    await typeInto(field(choiceCard(target, 1), 'admin-question-editor-choice-label-en'), 'No');
    return target;
  }

  it('sends an edit for all of them with the version read of each, after counting the answers of all', async () => {
    await editFor('all');
    expect(await submit()).toBeUndefined();
    expect(openDialog()!.textContent).toContain(`${E}.confirm.sharedCounts{"questions":2,"total":8}`);
    byTestId(openDialog()!, 'admin-question-editor-confirm')!.click();
    await settle();
    mocks.runCommand.mockResolvedValueOnce({
      type: 'success',
      status: 200,
      data: { type: 'saved', version: NEWER, movedTo: null, sharedCount: 1 }
    });
    expect(await submit()).toMatchObject({
      shareChoicesWith: [{ id: PEER.id, expectedVersion: PEER.updated_at }]
    });
    expect(mocks.track.mock.calls).toEqual([
      ['adminQuestions_changed', { kind: 'question', action: 'save', count: 2 }]
    ]);
  });

  it('sends an edit for this question alone, with its own counts', async () => {
    await editFor('this');
    expect(await submit()).toBeUndefined();
    expect(openDialog()!.textContent).toContain(`${E}.confirm.counts{"candidates":3,"parties":0}`);
    byTestId(openDialog()!, 'admin-question-editor-confirm')!.click();
    await settle();
    expect(await submit()).toMatchObject({ shareChoicesWith: [] });
  });
});

describe('QuestionForm — conflict and refusals', () => {
  it('after a save over a newer version: the conflict alert with Reload question, the newer version, Save question again, and the confirmation judged against the newer row', async () => {
    const current: AdminQuestionEditorRow = {
      ...QUESTION,
      updated_at: NEWER,
      choices: [
        { id: '1', label: { en: 'Changed', fi: 'Eri mieltä', sv: 'Av annan åsikt' }, normalizableValue: 1 },
        { id: '2', label: { en: 'Agree', fi: 'Samaa mieltä', sv: 'Av samma åsikt' }, normalizableValue: 2 }
      ]
    };
    const target = renderEdit({
      counts: { candidates: 0, organizations: 0 },
      form: { type: 'changed', current, counts: { candidates: 1, organizations: 1 } }
    });
    const banner = byTestId(target, 'admin-question-editor-conflict')!;
    expect(banner.getAttribute('role')).toBe('alert');
    expect(banner.textContent).toContain('adminApp.components.editorForm.conflict');
    expect(saveButton(target).textContent?.trim()).toBe(`${E}.saveAgain`);
    expect(field<HTMLInputElement>(choiceCard(target, 1), 'admin-question-editor-choice-label-en').value).toBe(
      'Disagree'
    );
    await expectNoAxeViolations(target);

    expect(await submit()).toBeUndefined();
    expect(openDialog()?.textContent).toContain(`${E}.confirm.counts{"candidates":1,"parties":1}`);
    byTestId(openDialog()!, 'admin-question-editor-confirm')!.click();
    await settle();
    expect(await submit()).toMatchObject({ expectedVersion: NEWER });

    const reload = byTestId(banner, 'admin-question-editor-reload')!;
    expect(reload.textContent?.trim()).toBe('adminApp.components.editorForm.reload');
    reload.click();
    await settle();
    expect(mocks.refreshAll).toHaveBeenCalledTimes(1);
    expect(onreload).toHaveBeenCalledTimes(1);
  });

  it.each<QuestionRefusal>(['answersInvalidated', 'invalid', 'forbidden', 'not-found', 'failure'])(
    'shows the %s refusal as one alert, with Back to questions only when the question cannot be saved here',
    async (reason) => {
      const target = renderEdit({ form: { type: 'refused', reason } });
      const banner = byTestId(target, 'admin-question-editor-refused')!;
      expect(banner.getAttribute('role')).toBe('alert');
      expect(banner.textContent).toContain(questionRefusalKey(reason));
      const back = banner.querySelector('a');
      if (reason === 'not-found' || reason === 'forbidden') {
        expect(back?.textContent?.trim()).toBe(`${Q}.category.back`);
        expect(back?.getAttribute('href')).toBe('/route/AdminAppQuestions');
      } else expect(back).toBeNull();
      expect(target.querySelectorAll('[data-testid="admin-question-editor-refused"]')).toHaveLength(1);
      await expectNoAxeViolations(target);
    }
  );

  it('shows a malformed reply as not saved', () => {
    const target = renderEdit({ form: { type: 'malformed' } });
    expect(byTestId(target, 'admin-question-editor-refused')?.textContent).toContain(`${Q}.errors.writeFailed`);
  });
});

describe('QuestionForm — leave guard', () => {
  it('holds a navigation away from unsaved changes in a danger dialog; Cancel keeps them and focuses Save, and confirming leaves', async () => {
    const target = renderEdit();
    const hold = guard();
    const away = new URL('/admin/questions', window.location.href);
    const cancelled = vi.fn();
    hold({ type: 'link', to: { url: away }, cancel: cancelled });
    expect(cancelled).not.toHaveBeenCalled();

    const name = field<HTMLTextAreaElement>(target, 'admin-question-editor-name-en');
    await typeInto(name, 'Taxes must rise');
    hold({ type: 'link', to: { url: away }, cancel: cancelled });
    await settle();
    expect(cancelled).toHaveBeenCalledTimes(1);
    let dialog = openDialog()!;
    expect(dialog.textContent).toContain('adminApp.components.editorForm.leave.title');
    expect(dialog.textContent).toContain('adminApp.components.editorForm.leave.body');
    await expectNoAxeViolations(document.body);
    cancelOf(dialog).click();
    await settle();
    expect(openDialog()).toBeUndefined();
    expect(document.activeElement).toBe(saveButton(target));
    expect(name.value).toBe('Taxes must rise');
    expect(mocks.goto).not.toHaveBeenCalled();

    hold({ type: 'link', to: { url: away }, cancel: cancelled });
    await settle();
    dialog = openDialog()!;
    const confirm = byTestId(dialog, 'admin-question-editor-leave-confirm')!;
    expect(confirm.textContent?.trim()).toBe('adminApp.components.editorForm.leave.confirm');
    confirm.click();
    await settle();
    expect(mocks.goto).toHaveBeenCalledTimes(1);
    expect(String(mocks.goto.mock.calls[0][0])).toBe(away.href);
    const after = vi.fn();
    hold({ type: 'link', to: { url: away }, cancel: after });
    expect(after).not.toHaveBeenCalled();
  });

  it('does not hold a clean form, a full unload, nor a navigation while a save is pending', async () => {
    const target = renderEdit({ counts: { candidates: 0, organizations: 0 } });
    const hold = guard();
    const away = new URL('/admin/questions', window.location.href);
    const cancelled = vi.fn();
    hold({ type: 'link', to: { url: away }, cancel: cancelled });
    await typeInto(field(target, 'admin-question-editor-name-en'), 'Taxes must rise');
    hold({ type: 'leave', to: null, cancel: cancelled });
    expect(cancelled).not.toHaveBeenCalled();
    mocks.runCommand.mockReturnValueOnce(new Promise(() => undefined));
    expect(await submit()).toBeDefined();
    hold({ type: 'goto', to: { url: away }, cancel: cancelled });
    expect(cancelled).not.toHaveBeenCalled();
    expect(openDialog()).toBeUndefined();
  });

  it('asks the browser before an unload only while the form is dirty', async () => {
    const target = renderEdit();
    expect(unload()).toBe(false);
    const name = field<HTMLTextAreaElement>(target, 'admin-question-editor-name-en');
    await typeInto(name, 'Taxes must rise');
    expect(unload()).toBe(true);
    await typeInto(name, 'Taxes should rise');
    expect(unload()).toBe(false);
  });
});

describe('QuestionForm — save row', () => {
  function row(root: ParentNode): HTMLElement {
    return root.querySelector<HTMLElement>('[role="group"][aria-label="adminApp.components.formActions.label"]')!;
  }

  function cancelButton(root: ParentNode): HTMLElement {
    return byTestId(root, 'admin-question-editor-cancel')!;
  }

  function isShown(root: ParentNode): boolean {
    return !row(root).classList.contains('invisible');
  }

  it('is the last child of the form, with Cancel before Save question', () => {
    const target = renderEdit();
    const form = byTestId(target, 'admin-question-editor-form')!;
    expect(form.lastElementChild).toBe(row(target));
    const cancel = cancelButton(target);
    expect(cancel.tagName).toBe('BUTTON');
    expect(cancel.getAttribute('href')).toBeNull();
    expect(cancel.textContent?.trim()).toBe('common.cancel');
    expect(cancel.compareDocumentPosition(saveButton(target)) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the row only while the stored question differs from the fields', async () => {
    const target = renderEdit();
    expect(isShown(target)).toBe(false);
    const name = field<HTMLTextAreaElement>(target, 'admin-question-editor-name-en');
    await typeInto(name, 'Taxes must rise');
    expect(isShown(target)).toBe(true);
    await typeInto(name, 'Taxes should rise');
    expect(isShown(target)).toBe(false);
    await expectNoAxeViolations(target);
  });

  it('enables Save question again after a save over a newer version', () => {
    const target = renderEdit({
      form: { type: 'changed', current: { ...QUESTION, updated_at: NEWER }, counts: COUNTS }
    });
    const save = saveButton(target);
    expect(save.textContent?.trim()).toBe(`${E}.saveAgain`);
    expect(save.getAttribute('aria-disabled')).toBeNull();
  });

  it('shows the row from the start on a new question', () => {
    expect(isShown(render())).toBe(true);
  });

  it('Cancel returns to the questions list without the leave dialog, even with unsaved changes', async () => {
    const target = renderEdit();
    await typeInto(field(target, 'admin-question-editor-name-en'), 'Taxes must rise');
    cancelButton(target).click();
    await settle();
    expect(mocks.goto).toHaveBeenCalledTimes(1);
    expect(String(mocks.goto.mock.calls[0][0])).toBe(new URL('/route/AdminAppQuestions', window.location.href).href);
    const cancelled = vi.fn();
    guard()({
      type: 'goto',
      to: { url: new URL('/route/AdminAppQuestions', window.location.href) },
      cancel: cancelled
    });
    await settle();
    expect(cancelled).not.toHaveBeenCalled();
    expect(openDialog()).toBeUndefined();
  });

  it('shows the status before Save question', () => {
    const target = renderEdit({ status: { message: 'Saved it' } });
    const status = byTestId(target, 'admin-question-editor-status')!;
    expect(row(target).contains(status)).toBe(true);
    expect(status.getAttribute('role')).toBeNull();
    expect(status.textContent?.trim()).toBe('Saved it');
    expect(
      status.compareDocumentPosition(target.querySelector('[data-form-save]')!) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });

  it('shows a refusal in the row above Save question, dismissible', async () => {
    const target = renderEdit({ form: { type: 'refused', reason: 'answersInvalidated' } });
    const refused = byTestId(target, 'admin-question-editor-refused')!;
    expect(row(target).contains(refused)).toBe(true);
    byTestId(target, 'admin-question-editor-refused-dismiss')!.click();
    await settle();
    expect(refused.textContent?.trim()).toBe('');
    expect(document.activeElement).toBe(saveButton(target));
  });

  it('shows the conflict banner in the row, not dismissible', () => {
    const target = renderEdit({
      form: { type: 'changed', current: { ...QUESTION, updated_at: NEWER }, counts: COUNTS }
    });
    const conflict = byTestId(target, 'admin-question-editor-conflict')!;
    expect(row(target).contains(conflict)).toBe(true);
    expect(byTestId(target, 'admin-question-editor-conflict-dismiss')).toBeNull();
  });

  it('shows the error summary in the row, and focuses it', async () => {
    const target = render();
    await typeInto(field(target, 'admin-question-editor-name-en'), ' ');
    expect(await submit()).toBeUndefined();
    const summary = byTestId(target, 'admin-question-editor-errors')!;
    expect(row(target).contains(summary)).toBe(true);
    expect(document.activeElement).toBe(summary);
  });
});
