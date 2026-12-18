/**
 * `ChoiceEditor.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters: the cards with their headings, ids, labels and ordinal values; the hidden `choices.order` with each id; moves that keep ids and values, re-set focus and are announced; Add choice with a new unique id and the next value; Remove with its focus order and the two-choice minimum; the scale warnings; field errors and missing-translation lines; the structure-change callback; and no axe violation in each state.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHOICE_ID_PATTERN } from '#lib/admin/questions/choiceId.ts';
import { ANNOUNCEMENT_DELAY_MS } from '#lib/components/input/liveAnnouncer.svelte.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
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

const { default: ChoiceEditor } = await import('./ChoiceEditor.svelte');

const C = 'adminApp.questions.editor.choices';
const LOCALES = ['en', 'fi'];
const LOCALE_NAMES = { en: 'English', fi: 'Suomi' };

function choice(key: string, id: string, en: string, value = ''): FormChoice {
  return { key, id, label: { en, fi: `${en}-fi` }, value };
}

const THREE: Array<FormChoice> = [
  choice('c0', '1', 'One', '1'),
  choice('c1', 'b', 'Two', '2'),
  choice('c2', 'choice-abc123', 'Three', '3')
];

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  vi.useRealTimers();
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

function byTestId(root: ParentNode, testId: string): HTMLElement | null {
  return root.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
}

function cards(root: ParentNode): Array<HTMLElement> {
  return [...root.querySelectorAll<HTMLElement>('[data-testid="admin-question-editor-choice"]')];
}

function cardIds(root: ParentNode): Array<string | null> {
  return cards(root).map((card) => card.getAttribute('data-choice-id'));
}

function button(card: HTMLElement, action: 'up' | 'down' | 'remove'): HTMLButtonElement {
  return byTestId(card, `admin-question-editor-choice-${action}`) as HTMLButtonElement;
}

function valueInput(card: HTMLElement): HTMLInputElement | null {
  return byTestId(card, 'admin-question-editor-choice-value') as HTMLInputElement | null;
}

function order(root: ParentNode): string {
  return root.querySelector<HTMLInputElement>('input[name="choices.order"]')!.value;
}

function announcer(root: ParentNode): string {
  return byTestId(root, 'admin-question-editor-choice-announcer')?.textContent?.trim() ?? '';
}

function headings(root: ParentNode): Array<string> {
  return [...root.querySelectorAll('h3')].map((heading) => heading.textContent?.trim() ?? '');
}

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await tick();
    await Promise.resolve();
  }
  flushSync();
}

async function press(element: HTMLElement): Promise<void> {
  element.click();
  await settle();
}

function setValue(card: HTMLElement, value: string): void {
  const control = valueInput(card)!;
  control.value = value;
  control.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

function values(list: Array<string>): Array<FormChoice> {
  return list.map((value, index) => choice(`c${index}`, `id${index}`, `L${index}`, value));
}

function warning(target: HTMLElement): string | undefined {
  return byTestId(target, 'admin-question-editor-scale-warning')?.textContent?.trim();
}

describe('ChoiceEditor', () => {
  it('renders a card per choice with its heading, id, a label per locale and, on ordinal, a value', async () => {
    const target = render();
    const fieldset = byTestId(target, 'admin-question-editor-choices')!;
    expect(fieldset.tagName).toBe('FIELDSET');
    expect(fieldset.querySelector('legend')?.textContent?.trim()).toBe(`${C}.legend`);
    expect(fieldset.textContent).toContain(`${C}.ordinalHint`);
    expect(cardIds(target)).toEqual(['1', 'b', 'choice-abc123']);
    expect(headings(target)).toEqual([1, 2, 3].map((position) => `${C}.heading{"position":${position}}`));
    expect(cards(target)[0].textContent).toContain(`${C}.id{"id":"1"}`);
    expect(cards(target)[0].querySelector('h3')?.getAttribute('tabindex')).toBe('-1');
    const en = byTestId(cards(target)[1], 'admin-question-editor-choice-label-en') as HTMLInputElement;
    expect(en.name).toBe('choices.c1.label.en');
    expect(en.value).toBe('Two');
    expect(en.required).toBe(true);
    const fi = byTestId(cards(target)[1], 'admin-question-editor-choice-label-fi') as HTMLInputElement;
    expect(fi.name).toBe('choices.c1.label.fi');
    expect(fi.required).toBe(false);
    const value = valueInput(cards(target)[2])!;
    expect(value.name).toBe('choices.c2.value');
    expect(value.type).toBe('number');
    expect(value.step).toBe('any');
    expect(value.required).toBe(true);
    expect(value.value).toBe('3');
    expect(target.textContent).toContain(`${C}.valueHint`);
    await expectNoAxeViolations(target);
  });

  it('shows no value on a categorical question and the plain hint', () => {
    const target = render({ type: 'singleChoiceCategorical' });
    expect(target.textContent).toContain(`${C}.hint`);
    expect(target.textContent).not.toContain(`${C}.ordinalHint`);
    expect(cards(target).map(valueInput)).toEqual([null, null, null]);
  });

  it('posts the display order with each id', () => {
    const target = render();
    const raw = order(target);
    expect(raw).toContain('"id":"1"');
    expect(JSON.parse(raw)).toEqual([
      { key: 'c0', id: '1' },
      { key: 'c1', id: 'b' },
      { key: 'c2', id: 'choice-abc123' }
    ]);
  });

  it('moves a choice down without changing any id or value, renumbers and keeps focus on Move down', async () => {
    vi.useFakeTimers();
    const target = render();
    const first = cards(target)[0];
    await press(button(first, 'down'));
    expect(cardIds(target)).toEqual(['b', '1', 'choice-abc123']);
    expect(JSON.parse(order(target))).toEqual([
      { key: 'c1', id: 'b' },
      { key: 'c0', id: '1' },
      { key: 'c2', id: 'choice-abc123' }
    ]);
    expect(order(target)).toContain('"id":"1"');
    expect(cards(target).map((card) => valueInput(card)!.value)).toEqual(['2', '1', '3']);
    expect(cards(target).map((card) => valueInput(card)!.name)).toEqual([
      'choices.c1.value',
      'choices.c0.value',
      'choices.c2.value'
    ]);
    expect(headings(target)).toEqual([1, 2, 3].map((position) => `${C}.heading{"position":${position}}`));
    expect(cards(target)[1]).toBe(first);
    expect(document.activeElement).toBe(button(first, 'down'));
    vi.advanceTimersByTime(ANNOUNCEMENT_DELAY_MS);
    flushSync();
    expect(announcer(target)).toBe(`${C}.moved{"label":"One","position":2,"count":3}`);
  });

  it('disables Move up on the first card and Move down on the last, and moves focus to the other button at an edge', async () => {
    const target = render();
    expect(button(cards(target)[0], 'up').disabled).toBe(true);
    expect(button(cards(target)[0], 'down').disabled).toBe(false);
    expect(button(cards(target)[2], 'down').disabled).toBe(true);
    const middle = cards(target)[1];
    await press(button(middle, 'down'));
    expect(cards(target)[2]).toBe(middle);
    expect(document.activeElement).toBe(button(middle, 'up'));
    await expectNoAxeViolations(target);
    const third = cards(target)[1];
    await press(button(third, 'up'));
    await press(button(third, 'up'));
    expect(cards(target)[0]).toBe(third);
    expect(document.activeElement).toBe(button(third, 'down'));
    expect(cardIds(target)).toEqual(['choice-abc123', '1', 'b']);
    await expectNoAxeViolations(target);
  });

  it('names a moved choice by its heading when its label is empty', async () => {
    vi.useFakeTimers();
    const target = render({ choices: [choice('c0', 'a', '', '1'), choice('c1', 'b', 'B', '2')] });
    await press(button(cards(target)[0], 'down'));
    vi.advanceTimersByTime(ANNOUNCEMENT_DELAY_MS);
    flushSync();
    expect(announcer(target)).toBe(`${C}.moved{"label":"${C}.heading{\\"position\\":2}","position":2,"count":2}`);
  });

  it('adds a choice with a new unique id, empty labels and the next value, focusing its label', async () => {
    vi.useFakeTimers();
    const onstructurechange = vi.fn();
    const target = render({ onstructurechange });
    await press(byTestId(target, 'admin-question-editor-choice-add')!);
    expect(cards(target)).toHaveLength(4);
    const added = cards(target)[3];
    const id = added.getAttribute('data-choice-id')!;
    expect(id).toMatch(CHOICE_ID_PATTERN);
    expect(['1', 'b', 'choice-abc123']).not.toContain(id);
    const en = byTestId(added, 'admin-question-editor-choice-label-en') as HTMLInputElement;
    expect(en.value).toBe('');
    expect(valueInput(added)!.value).toBe('4');
    expect(document.activeElement).toBe(en);
    expect(JSON.parse(order(target)).at(-1)).toEqual({ key: expect.stringMatching(/^n\d+$/), id });
    expect(onstructurechange).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(ANNOUNCEMENT_DELAY_MS);
    flushSync();
    expect(announcer(target)).toBe(`${C}.added{"position":4}`);
  });

  it('gives an added ordinal choice the value 1 when no choice has one, and a categorical one no value', async () => {
    const ordinal = render({ choices: [choice('c0', 'a', 'A'), choice('c1', 'b', 'B')] });
    await press(byTestId(ordinal, 'admin-question-editor-choice-add')!);
    expect(valueInput(cards(ordinal)[2])!.value).toBe('1');
    const categorical = render({ type: 'multipleChoiceCategorical' });
    await press(byTestId(categorical, 'admin-question-editor-choice-add')!);
    expect(valueInput(cards(categorical)[3])).toBeNull();
  });

  it('removes a choice, focusing the next heading, then disables Remove at two choices with its reason', async () => {
    vi.useFakeTimers();
    const target = render();
    const second = cards(target)[1];
    await press(button(cards(target)[0], 'remove'));
    expect(cardIds(target)).toEqual(['b', 'choice-abc123']);
    expect(document.activeElement).toBe(second.querySelector('h3'));
    vi.advanceTimersByTime(ANNOUNCEMENT_DELAY_MS);
    flushSync();
    expect(announcer(target)).toBe(`${C}.removed{"position":1}`);
    const minimum = [...target.querySelectorAll('p')].find((line) => line.textContent?.trim() === `${C}.minimum`)!;
    expect(minimum).toBeDefined();
    for (const card of cards(target)) {
      const remove = button(card, 'remove');
      expect(remove.getAttribute('aria-disabled')).toBe('true');
      expect(remove.getAttribute('aria-describedby')?.split(' ')).toContain(minimum.id);
    }
    await press(button(cards(target)[0], 'remove'));
    expect(cards(target)).toHaveLength(2);
  });

  it('focuses the previous heading when the last choice is removed', async () => {
    const target = render();
    const second = cards(target)[1];
    await press(button(cards(target)[2], 'remove'));
    expect(document.activeElement).toBe(second.querySelector('h3'));
    expect(button(second, 'remove').getAttribute('aria-describedby')?.split(' ')).toContain(
      second.querySelector('h3')!.id
    );
  });

  it('calls onstructurechange once after each add, remove and move, after the page shows it', async () => {
    const counts: Array<number> = [];
    const onstructurechange = vi.fn(() => counts.push(cards(document.body).length));
    const target = render({ onstructurechange });
    await press(byTestId(target, 'admin-question-editor-choice-add')!);
    await press(button(cards(target)[0], 'remove'));
    await press(button(cards(target)[0], 'down'));
    expect(onstructurechange).toHaveBeenCalledTimes(3);
    expect(counts).toEqual([4, 3, 3]);
  });

  it('warns when ordinal values are out of the display order or duplicated, but not when they run either way', () => {
    expect(warning(render({ choices: values(['1', '3', '2']) }))).toBe(`${C}.scaleOrder`);
    expect(warning(render({ choices: values(['1', '2', '2']) }))).toBe(`${C}.scaleDuplicate`);
    expect(warning(render({ choices: values(['3', '2', '1']) }))).toBeUndefined();
    expect(warning(render({ choices: values(['1', '2', '3']) }))).toBeUndefined();
    const live = render({ choices: values(['1', '2', '3']) });
    setValue(cards(live)[2], '0');
    expect(warning(live)).toBe(`${C}.scaleOrder`);
    expect(warning(render({ type: 'singleChoiceCategorical', choices: values(['1', '3', '2']) }))).toBeUndefined();
  });

  it('shows a choice error on its own field and a list error under the legend', () => {
    const target = render({
      errors: [
        { field: 'choice:c1:label', code: 'choiceLabelMissing', params: { position: 2, language: 'en' } },
        { field: 'choice:c2:value', code: 'choiceValueMissing', params: { position: 3 } },
        { field: 'choices', code: 'scaleFlat' }
      ]
    });
    const [first, second, third] = cards(target);
    expect(second.textContent).toContain(
      'adminApp.questions.editor.errors.choiceLabelMissing{"position":2,"language":"English"}'
    );
    expect(first.textContent).not.toContain('choiceLabelMissing');
    expect(valueInput(third)!.getAttribute('aria-invalid')).toBe('true');
    expect(third.textContent).toContain('adminApp.questions.editor.errors.choiceValueMissing{"position":3}');
    const fieldset = byTestId(target, 'admin-question-editor-choices')!;
    const listError = [...fieldset.querySelectorAll('p')].find(
      (line) => line.textContent?.trim() === 'adminApp.questions.editor.errors.scaleFlat'
    )!;
    expect(fieldset.getAttribute('aria-describedby')?.split(' ')).toContain(listError.id);
  });

  it('shows a missing-translation line after the label of the choice it belongs to', () => {
    const target = render({ missingLines: { c0: 'Missing in Suomi.' } });
    const lines = [...target.querySelectorAll('[data-testid="admin-question-editor-missing"]')];
    expect(lines).toHaveLength(1);
    expect(lines[0].textContent?.trim()).toBe('Missing in Suomi.');
    expect(cards(target)[0].contains(lines[0])).toBe(true);
    expect(lines[0].previousElementSibling?.tagName).toBe('FIELDSET');
    const labelField = lines[0].previousElementSibling!;
    expect(labelField.getAttribute('aria-describedby')?.split(' ')).toContain(lines[0].id);
    expect(cards(target)[1].querySelector('fieldset')?.getAttribute('aria-describedby') ?? '').not.toContain('missing');
  });

  it('has no axe violation with two choices and Remove disabled', async () => {
    const target = render({ choices: [choice('c0', 'a', 'A', '1'), choice('c1', 'b', 'B', '2')] });
    expect(button(cards(target)[0], 'remove').getAttribute('aria-disabled')).toBe('true');
    await expectNoAxeViolations(target);
  });

  it('has no axe violation with five ordinal choices and a scale warning', async () => {
    const target = render({
      choices: ['1', '2', '4', '3', '5'].map((value, index) => choice(`c${index}`, String(index), `L${index}`, value))
    });
    const warning = byTestId(target, 'admin-question-editor-scale-warning')!;
    expect(warning).not.toBeNull();
    const fieldset = byTestId(target, 'admin-question-editor-choices')!;
    expect(fieldset.getAttribute('aria-describedby')?.split(' ')).toContain(warning.id);
    await expectNoAxeViolations(target);
  });
});
