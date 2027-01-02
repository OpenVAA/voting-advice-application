/**
 * `ChoiceEditor.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters: the rows with their texts, ids and values; the hidden `choices.order`; moving, adding and removing from the row's menu; Enter and pasting; values set by hand; ready-made choices and those of another question, asked about first when a choice has a text; the lock on choices other questions have too; errors and the warning on uneven values; and no axe violation in each state.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { mockLayout, press, settle } from '#lib/admin/components/popup/popup.testUtils.ts';
import { CHOICE_ID_PATTERN } from '#lib/admin/questions/choiceId.ts';
import { ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { ScaleQuestion } from '#lib/admin/questions/choiceScale.ts';
import type { FormChoice } from '#lib/admin/questions/questionForm.ts';
import type { ChoiceEditorProps } from './ChoiceEditor.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

const context = {
  t,
  get locale() {
    return 'en';
  }
};

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('#lib/contexts/component/index.ts', () => ({ getComponentContext: () => ({ t, darkMode: false }) }));
vi.mock('#lib/i18n/index.ts', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  catalogMessageInEach: (key: string, _: object, locales: ReadonlyArray<string>) =>
    Object.fromEntries(locales.map((locale) => [locale, `${locale}:${key.split('.').at(-1)}`]))
}));

const { default: ChoiceEditor } = await import('./ChoiceEditor.svelte');

const C = 'adminApp.questions.editor.choices';
const T = 'admin-question-editor-';
const LOCALES = ['en', 'fi'];
const LOCALE_NAMES = { en: 'English', fi: 'Suomi' };

function choice(key: string, id: string, en: string, value = ''): FormChoice {
  return { key, id, label: { en, fi: `${en}-fi` }, value };
}

function scaleOf(...values: Array<string>): Array<FormChoice> {
  return values.map((value, index) => choice(`c${index}`, `id${index}`, `L${index}`, value));
}

const THREE = scaleOf('1', '2', '3');

function question(id: string, name: string, choices: ReadonlyArray<[string, number]>, candidates = 0): ScaleQuestion {
  return {
    id,
    name: { en: name },
    updated_at: '2026-01-01',
    choices: choices.map(([en, normalizableValue], index) => ({
      id: `${id}-${index}`,
      label: { en, fi: `${en}-fi` },
      normalizableValue
    })),
    answers: { candidates, organizations: 0 }
  };
}

const PEER = question(
  'peer',
  'Peer question',
  [
    ['L0', 1],
    ['L1', 2],
    ['L2', 3]
  ],
  2
);
const OTHER = question('other', 'Other question', [
  ['Never', 0],
  ['Always', 10]
]);

let teardown: Array<() => void> = [];
let restoreDialogs: () => void;

beforeAll(() => {
  mockLayout();
  restoreDialogs = polyfillDialogs();
  return () => restoreDialogs();
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(props: Partial<ChoiceEditorProps> = {}): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(ChoiceEditor, {
    target,
    props: {
      type: 'singleChoiceOrdinal',
      choices: THREE,
      locales: LOCALES,
      localeNames: LOCALE_NAMES,
      ...props
    } as ChoiceEditorProps
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function part<TElement extends HTMLElement = HTMLInputElement>(root: ParentNode, name: string): TElement | null {
  return root.querySelector<TElement>(`[data-testid="${T}${name}"]`);
}

function rows(root: ParentNode): Array<HTMLElement> {
  return [...root.querySelectorAll<HTMLElement>(`[data-testid="${T}choice"]`)];
}

function text(row: HTMLElement, locale = 'en'): HTMLInputElement {
  return part(row, `choice-label-${locale}`)!;
}

function texts(root: ParentNode, locale = 'en'): Array<string> {
  return rows(root).map((row) => text(row, locale).value);
}

function values(root: ParentNode): Array<string | undefined> {
  return rows(root).map((row) => part(row, 'choice-value')?.value);
}

function order(root: ParentNode): Array<{ key: string; id: string }> {
  return JSON.parse(root.querySelector<HTMLInputElement>('input[name="choices.order"]')!.value);
}

async function click(element: HTMLElement | null): Promise<void> {
  element!.click();
  await settle();
}

/** Choose an item of a menu, which the popup library renders outside the editor. */
async function fromMenu(trigger: HTMLElement | null, item: string): Promise<void> {
  trigger!.focus();
  await press('Enter');
  await click(part<HTMLElement>(document, item));
}

function rowMenu(target: HTMLElement, index: number, item: string): Promise<void> {
  return fromMenu(part(rows(target)[index], 'choice-actions'), `choice-${item}`);
}

function openDialog(): HTMLDialogElement | undefined {
  return [...document.querySelectorAll('dialog')].find(({ open }) => open);
}

/** Choose a ready-made set and confirm that it replaces the choices. */
async function useSet(target: HTMLElement, item: string): Promise<void> {
  await fromMenu(part(target, 'choice-sets'), item);
  await click(part(openDialog()!, 'choice-replace-confirm'));
}

async function editByHand(target: HTMLElement): Promise<void> {
  await click(part(target, 'choice-by-hand'));
  await click(part(openDialog()!, 'choice-by-hand-confirm'));
}

async function setValue(target: HTMLElement, index: number, value: string): Promise<void> {
  const control = part(rows(target)[index], 'choice-value')!;
  control.value = value;
  control.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
}

function paste(input: HTMLInputElement, content: string): Event {
  const event = Object.assign(new Event('paste', { bubbles: true, cancelable: true }), {
    clipboardData: { getData: () => content }
  });
  input.dispatchEvent(event);
  return event;
}

describe('ChoiceEditor — rows', () => {
  it('shows a row per choice with a required text per language, and the value automatically', async () => {
    const target = render();
    expect(rows(target).map((row) => row.dataset.choiceId)).toEqual(['id0', 'id1', 'id2']);
    expect(rows(target)[1].getAttribute('aria-label')).toBe(`${C}.heading{"position":2}`);
    expect(text(rows(target)[1]).name).toBe('choices.c1.label.en');
    expect(text(rows(target)[1], 'fi').name).toBe('choices.c1.label.fi');
    expect(texts(target, 'fi')).toEqual(['L0-fi', 'L1-fi', 'L2-fi']);
    expect(values(target)).toEqual(['1', '2', '3']);
    expect(part(rows(target)[0], 'choice-value')!.type).toBe('hidden');
    expect(order(target)).toEqual(THREE.map(({ key, id }) => ({ key, id })));
    await expectNoAxeViolations(document.body);
  });

  it('shows no value on a question of another type, nor ready-made choices on a ranking', () => {
    expect(values(render({ type: 'singleChoiceCategorical' }))).toEqual([undefined, undefined, undefined]);
    expect(part(render({ type: 'preferenceOrder' }), 'choice-sets')).toBeNull();
  });

  it('says an empty text is missing in its field', () => {
    const target = render({ choices: [{ ...THREE[0], label: { en: 'Yes' } }, THREE[1]] });
    expect(text(rows(target)[0], 'fi').placeholder).toBe(`${C}.missing`);
  });

  it('moves a choice from its menu, the values staying with the places, and says so', async () => {
    const onstructurechange = vi.fn();
    const target = render({ onstructurechange });
    await rowMenu(target, 0, 'down');
    expect(texts(target)).toEqual(['L1', 'L0', 'L2']);
    expect(order(target).map(({ id }) => id)).toEqual(['id1', 'id0', 'id2']);
    expect(values(target)).toEqual(['1', '2', '3']);
    expect(onstructurechange).toHaveBeenCalledOnce();
    await new Promise((resolve) => setTimeout(resolve, ANNOUNCEMENT_DELAY_MS));
    flushSync();
    expect(part(target, 'choice-announcer')!.textContent?.trim()).toBe(
      `${C}.moved{"label":"L0","position":2,"count":3}`
    );
  });

  it.each([
    { item: 'down', from: 0, to: 1 },
    { item: 'up', from: 2, to: 1 }
  ])('keeps the focus on the menu of a choice moved $item', async ({ item, from, to }) => {
    const target = render();
    const { id } = order(target)[from];
    await rowMenu(target, from, item);
    expect(order(target)[to].id).toBe(id);
    expect(document.activeElement).toBe(part(rows(target)[to], 'choice-actions'));
  });

  it('adds a choice last, or above another, with an id of its own and the focus in its text', async () => {
    const target = render();
    await click(part(target, 'choice-add'));
    expect(texts(target)).toEqual(['L0', 'L1', 'L2', '']);
    expect(order(target)[3].id).toMatch(CHOICE_ID_PATTERN);
    expect(document.activeElement).toBe(text(rows(target)[3]));
    await rowMenu(target, 1, 'add-above');
    expect(texts(target)).toEqual(['L0', '', 'L1', 'L2', '']);
    expect(values(target)).toEqual(['1', '2', '3', '4', '5']);
    expect(document.activeElement).toBe(text(rows(target)[1]));
  });

  it('removes a choice, focusing the next one, until two are left', async () => {
    const target = render();
    await rowMenu(target, 0, 'remove');
    expect(texts(target)).toEqual(['L1', 'L2']);
    expect(document.activeElement).toBe(text(rows(target)[0]));
    await rowMenu(target, 0, 'remove');
    expect(rows(target)).toHaveLength(2);
  });

  it('goes to the next row on Enter and adds one after the last', async () => {
    const target = render({ choices: THREE.slice(0, 2) });
    text(rows(target)[0], 'fi').focus();
    expect((await press('Enter')).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(text(rows(target)[1], 'fi'));
    await press('Enter');
    expect(rows(target)).toHaveLength(3);
    expect(document.activeElement).toBe(text(rows(target)[2], 'fi'));
  });

  it('fills rows and languages from pasted lines and tabs, and leaves a plain text to the browser', async () => {
    const target = render({ choices: THREE.slice(0, 2) });
    expect(paste(text(rows(target)[0]), 'Plain').defaultPrevented).toBe(false);
    expect(paste(text(rows(target)[1]), 'No\tEi\r\n\r\nMaybe\tEhkä\tKanske\n').defaultPrevented).toBe(true);
    await settle();
    expect(texts(target)).toEqual(['L0', 'No', 'Maybe']);
    expect(texts(target, 'fi')).toEqual(['L0-fi', 'Ei', 'Ehkä']);
    paste(text(rows(target)[0], 'fi'), 'A\nB');
    await settle();
    expect(texts(target)).toEqual(['L0', 'No', 'Maybe']);
    expect(texts(target, 'fi')).toEqual(['A', 'B', 'Ehkä']);
  });
});

describe('ChoiceEditor — values set by hand', () => {
  it('asks first, then edits them, and goes back to automatic ones', async () => {
    const target = render();
    await click(part(target, 'choice-by-hand'));
    expect(openDialog()!.textContent).toContain(`${C}.byHand.body`);
    expect(part(rows(target)[0], 'choice-value')!.type).toBe('hidden');
    await click(part(openDialog()!, 'choice-by-hand-confirm'));
    expect(openDialog()).toBeUndefined();
    expect(document.activeElement).toBe(part(rows(target)[0], 'choice-value'));
    await setValue(target, 2, '10');
    expect(values(target)).toEqual(['1', '2', '10']);
    await click(part(target, 'choice-by-hand'));
    expect(values(target)).toEqual(['1', '2', '3']);
    expect(document.activeElement).toBe(part(target, 'choice-by-hand'));
  });

  it('gives a new place a value between its neighbours', async () => {
    const target = render({ choices: scaleOf('0', '1', '4') });
    await rowMenu(target, 2, 'add-above');
    expect(values(target)).toEqual(['0', '1', '2.5', '4']);
    await click(part(target, 'choice-add'));
    expect(values(target)).toEqual(['0', '1', '2.5', '4', '5.5']);
  });

  it('warns of uneven values and refuses ones that turn back or repeat', async () => {
    const target = render();
    const group = part(target, 'choices')!;
    await editByHand(target);
    expect(part(target, 'scale-warning')).toBeNull();
    await setValue(target, 2, '9');
    expect(part(target, 'scale-warning')!.textContent).toContain(`${C}.uneven`);
    expect(group.getAttribute('aria-describedby')).toContain(part(target, 'scale-warning')!.id);
    await new Promise((resolve) => setTimeout(resolve, ANNOUNCEMENT_DELAY_MS));
    flushSync();
    expect(part(target, 'choice-announcer')!.textContent?.trim()).toBe(`${C}.uneven`);
    for (const value of ['2', '0']) {
      await setValue(target, 2, value);
      const error = group.querySelector('[aria-live="assertive"] [id$="-choices-error"]')!;
      expect(error.textContent).toContain('adminApp.questions.editor.errors.scaleNotMonotonic');
      expect(group.getAttribute('aria-describedby')).toContain(error.id);
      expect(part(target, 'scale-warning')).toBeNull();
    }
    await expectNoAxeViolations(document.body);
  });

  it('says that values that are all the same need two different ones, as the save does', async () => {
    const target = render({ choices: THREE.slice(0, 2) });
    await editByHand(target);
    await setValue(target, 1, '1');
    const text = part(target, 'choices')!.textContent;
    expect(text).toContain('adminApp.questions.editor.errors.scaleFlat');
    expect(text).not.toContain('adminApp.questions.editor.errors.scaleNotMonotonic');
    expect(part(target, 'scale-warning')).toBeNull();
  });
});

describe('ChoiceEditor — ready-made choices', () => {
  it('asks before a set replaces choices that have a text, and keeps them when the admin cancels', async () => {
    const target = render();
    await fromMenu(part(target, 'choice-sets'), 'choice-set-yesNo');
    expect(openDialog()!.textContent).toContain(`${C}.sets.replaceTitle{"count":3}`);
    expect(texts(target)).toEqual(['L0', 'L1', 'L2']);
    await expectNoAxeViolations(document.body);
    await press('Escape');
    expect(openDialog()).toBeUndefined();
    expect(texts(target)).toEqual(['L0', 'L1', 'L2']);
    expect(order(target).map(({ id }) => id)).toEqual(['id0', 'id1', 'id2']);
  });

  it('replaces empty choices at once', async () => {
    const empty = [0, 1].map((index) => ({
      key: `c${index}`,
      id: `id${index}`,
      label: { en: '', fi: ' ' },
      value: ''
    }));
    const target = render({ choices: empty });
    await fromMenu(part(target, 'choice-sets'), 'choice-set-agree5');
    expect(openDialog()).toBeUndefined();
    expect(rows(target)).toHaveLength(5);
  });

  it('replaces the choices by a set in every language, with new ids', async () => {
    const target = render();
    await useSet(target, 'choice-set-yesNo');
    expect(openDialog()).toBeUndefined();
    expect(rows(target)).toHaveLength(2);
    expect(texts(target).every((label) => label.startsWith('en:'))).toBe(true);
    expect(texts(target, 'fi').every((label) => label.startsWith('fi:'))).toBe(true);
    expect(order(target).every(({ id }) => CHOICE_ID_PATTERN.test(id))).toBe(true);
    expect(values(target)).toEqual(['1', '2']);
  });

  it('takes the choices and the values of another question, found by its name', async () => {
    const target = render({ scaleQuestions: [PEER, { ...PEER, id: 'peer2' }, OTHER] });
    await fromMenu(part(target, 'choice-sets'), 'choice-set-other');
    const dialog = openDialog()!;
    function items(): Array<HTMLElement> {
      return [...dialog.querySelectorAll<HTMLElement>(`[data-testid="${T}other-choices-item"]`)];
    }
    expect(items()).toHaveLength(2);
    expect(items()[0].textContent).toContain('L0 · L1 · L2');
    expect(items()[0].textContent).toContain(`${C}.other.namedMore{"question":"Peer question","count":1}`);
    expect(items()[1].textContent).toContain(`${C}.other.values{"values":"0, 10"}`);
    const status = dialog.querySelector('[role="status"]')!;
    expect(status.textContent).toContain(`${C}.other.found{"count":2}`);
    await expectNoAxeViolations(document.body);
    const search = part(dialog, 'other-choices-search')!;
    search.value = 'other q';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    expect(items()).toHaveLength(1);
    expect(status.textContent).toContain(`${C}.other.found{"count":1}`);
    search.value = 'no such text';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    expect(status.textContent).toContain(`${C}.other.noMatch`);
    search.value = 'other q';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await settle();
    await click(items()[0]);
    await click(part(openDialog()!, 'choice-replace-confirm'));
    expect(openDialog()).toBeUndefined();
    expect(texts(target)).toEqual(['Never', 'Always']);
    expect(texts(target, 'fi')).toEqual(['Never-fi', 'Always-fi']);
    expect(values(target)).toEqual(['0', '10']);
    expect(part(rows(target)[0], 'choice-value')!.type).toBe('number');
  });

  it('offers no other choices where no question has any', async () => {
    const target = render();
    part<HTMLElement>(target, 'choice-sets')!.focus();
    await press('Enter');
    expect(part(document, 'choice-set-agree5')).not.toBeNull();
    expect(part(document, 'choice-set-other')).toBeNull();
  });
});

describe('ChoiceEditor — choices other questions have too', () => {
  it('locks them until the admin has said where the edits go', async () => {
    const target = render({ scaleQuestions: [PEER], peers: [PEER] });
    expect(text(rows(target)[0]).readOnly).toBe(true);
    expect(part(target, 'choice-add')).toBeNull();
    expect(part(target, 'choice-actions')).toBeNull();
    expect(part(target, 'choice-shared')!.textContent).toContain(`${C}.shared.count{"count":1}`);
    const group = part(target, 'choices')!;
    expect(group.getAttribute('aria-describedby')).toBe(part(target, 'choice-shared')!.id);
    await expectNoAxeViolations(document.body);

    await click(text(rows(target)[0]));
    const dialog = openDialog()!;
    expect(dialog.textContent).toContain(`${C}.shared.answered{"count":1}`);
    expect(dialog.textContent).toContain('Peer question');
    await expectNoAxeViolations(document.body);
    await click(part(dialog, 'shared-all'));
    expect(text(rows(target)[0]).readOnly).toBe(false);
    expect(group.getAttribute('aria-describedby')).toBe(target.querySelector('[id$="-choices-hint"]')!.id);
    expect(part(target, 'choice-shared')!.textContent).toContain(`${C}.shared.goesToAll{"count":2}`);
    expect(document.activeElement).toBe(text(rows(target)[0]));

    await click(part(target, 'choice-shared')!.querySelector('button'));
    await click(part(openDialog()!, 'shared-this'));
    expect(part(target, 'choice-shared')!.textContent).toContain(`${C}.shared.goesToThis`);
  });

  it('asks nothing on a question of another type', () => {
    const target = render({ type: 'singleChoiceCategorical', peers: [PEER] });
    expect(text(rows(target)[0]).readOnly).toBe(false);
    expect(part(target, 'choice-shared')).toBeNull();
  });
});

it('ChoiceEditor shows each error where it belongs', async () => {
  const E = 'adminApp.questions.editor.errors';
  const target = render({
    choices: scaleOf('1', '', '5'),
    errors: [
      { field: 'choice:c0:label', code: 'choiceLabelMissing', params: { position: 1, language: 'en' } },
      { field: 'choice:c1:value', code: 'choiceValueMissing', params: { position: 2 } },
      { field: 'choices', code: 'scaleFlat' }
    ]
  });
  const [first, second, third] = rows(target);
  expect(first.textContent).toContain(`${E}.choiceLabelMissing{"position":1,"language":"English"}`);
  expect(second.textContent).toContain(`${E}.choiceValueMissing{"position":2}`);
  expect(part(second, 'choice-value')!.getAttribute('aria-invalid')).toBe('true');
  expect(third.textContent).not.toContain(E);
  expect(part(target, 'choices')!.textContent).toContain(`${E}.scaleFlat`);
  await expectNoAxeViolations(document.body);
});
