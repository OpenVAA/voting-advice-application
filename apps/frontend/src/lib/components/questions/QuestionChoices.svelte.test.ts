/**
 * `QuestionChoices` — the class set on each choice input, per branch.
 *
 * In `display` mode an option that the voter did not pick is drawn as a small dot, and in a comparison or a compact question to answer as a small open circle, a class set applied through `cn`, so these cases assert the final class set of each input. The answers of others are markers beside the inputs.
 *
 * `cn` merges, so the dot's classes replace the base sizes rather than sitting alongside them: a dimmed input carries `h-16` and not `h-32`.
 *
 * Assertions read `classList`, not the raw attribute, because the merge makes no promise about token order.
 */

import { DataRoot, MultipleChoiceCategoricalQuestion, OBJECT_TYPE, QUESTION_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { entityStub } from './__tests__/entityStub';
import type { QuestionChoicesProps } from './QuestionChoices.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    locale: 'en',
    locales: ['en'],
    darkMode: false
  })
}));

const QuestionChoices = (await import('./QuestionChoices.svelte')).default;

/**
 * The tokens the full-size (undimmed) branch must carry, and ONLY those that actually discriminate between the branches.
 *
 * `border-lg` is not in this list although it is in both base class strings: it is a border width and the dot's `border-none` is a border style, so both survive the merge. A separate case below asserts that.
 */
const FULL_SIZE = ['h-32', 'w-32', 'outline-4'] as const;
/** The tokens the dimmed branch must carry. */
const DIMMED = ['m-8', 'h-16', 'w-16', 'border-none', 'bg-(--line-bg)', 'outline-2'] as const;
/** The tokens of an unpicked choice that can be picked, where such are drawn small. */
const OPEN_CIRCLE = [
  'm-8',
  'h-16',
  'w-16',
  'border-lg',
  'border-solid',
  'border-secondary',
  'bg-base-100',
  'outline-base-100',
  'group-hover/choice:bg-primary',
  'outline-2'
] as const;
/** The tokens an open circle must not carry: the full size's and the dot's look. */
const NOT_OPEN_CIRCLE = [...FULL_SIZE, 'border-none', 'bg-(--line-bg)', 'outline-(--radio-bg)'] as const;

/** Someone else's answer. */
function other(name: string, ...selectedIds: Array<string>): NonNullable<QuestionChoicesProps['compare']>[number] {
  return { entity: entityStub(name), selectedIds };
}

/**
 * A question fixture.
 *
 * `@openvaa/data`'s guards are structural rather than `instanceof` — `isDataObject` checks `'objectType' in obj` against `Object.values(OBJECT_TYPE)` and `getCustomData` is `object.customData ?? {}` — so a plain object literal carrying `objectType`, `id`, `text`, `choices` and `customData` is a sufficient subject, cast to the prop type.
 */
function question(objectType: string): QuestionChoicesProps['question'] {
  return {
    objectType,
    id: 'q1',
    text: 'A question',
    choices: [
      { id: 'A', label: 'Choice A' },
      { id: 'B', label: 'Choice B' },
      { id: 'C', label: 'Choice C' }
    ],
    customData: {}
  } as unknown as QuestionChoicesProps['question'];
}

let target: HTMLElement;
let teardown: Array<() => void> = [];

/** Mount the component. The single seam every case below goes through. */
function mountSubject(props: Partial<QuestionChoicesProps>): void {
  target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(QuestionChoices, {
    target,
    props: { question: question(OBJECT_TYPE.SingleChoiceOrdinalQuestion), ...props } as QuestionChoicesProps
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
}

/** The choice inputs in document order, keyed by their `value` so cases can name a choice. */
function input(value: string): HTMLInputElement {
  const found = target.querySelector<HTMLInputElement>(`input[value="${value}"]`);
  expect(found, `expected an input for choice ${value}`).not.toBeNull();
  return found!;
}

/** Assert the input carries every token in `present` and none of those in `absent`. */
function expectClasses(
  element: HTMLInputElement,
  { present, absent }: { present: ReadonlyArray<string>; absent: ReadonlyArray<string> }
): void {
  const classes = [...element.classList];
  for (const token of present) expect(classes, `expected ${token} on ${element.value}`).toContain(token);
  for (const token of absent) expect(classes, `expected NO ${token} on ${element.value}`).not.toContain(token);
}

/** The initials of those marked at the choice, in document order. */
function markersAt(value: string): Array<string | undefined> {
  return [...input(value).closest('label')!.querySelectorAll('[data-testid="entity-selected-answer"]')].map((marker) =>
    marker.textContent?.trim()
  );
}

/** The element that says whose answer the choice at `index` is. */
function answererAt(value: string): HTMLElement | null {
  const id = input(value).getAttribute('aria-describedby');
  return id ? document.getElementById(id) : null;
}

afterEach(() => {
  for (const stop of teardown.reverse()) stop();
  teardown = [];
});

describe('QuestionChoices — display mode, single choice', () => {
  it("case 1: draws every option but the voter's as a dot, and marks the other's", () => {
    mountSubject({ mode: 'display', selectedId: 'A', compare: [other('Candidate', 'B')] });

    expectClasses(input('A'), { present: FULL_SIZE, absent: DIMMED });

    expectClasses(input('B'), { present: DIMMED, absent: FULL_SIZE });
    expect(markersAt('B')).toEqual(['C']);

    expectClasses(input('C'), { present: DIMMED, absent: FULL_SIZE });
    expect(markersAt('C')).toEqual([]);
  });

  it('labels an option both sides picked with the one message naming both', () => {
    mountSubject({ mode: 'display', selectedId: 'A', compare: [other('Candidate', 'A')] });

    expect(target.textContent).toContain('questions.answers.yourAndOtherAnswer');
    expect(target.textContent).not.toContain('&');
  });

  it('case 3: dims EVERY option when nothing at all is selected', () => {
    // Pins that the dimming predicate carries no "something is selected" guard. That is exactly what distinguishes it from the neighbouring `sr-only` predicate, which DOES carry one — with nothing selected the labels stay visible but every option is still dimmed. Merging the two would be a behaviour change, and this case is what catches it.
    mountSubject({ mode: 'display', selectedId: null });

    for (const id of ['A', 'B', 'C']) expectClasses(input(id), { present: DIMMED, absent: FULL_SIZE });
  });

  it('case 5: the dimmed const OVERRIDES the base sizes rather than being added alongside them', () => {
    mountSubject({ mode: 'display', selectedId: 'A', compare: [other('Candidate', 'B')] });

    const classes = [...input('C').classList];
    expect(classes).toContain('h-16');
    expect(classes).not.toContain('h-32');
    expect(classes).toContain('w-16');
    expect(classes).not.toContain('w-32');
    expect(classes).toContain('outline-2');
    expect(classes).not.toContain('outline-4');
  });

  it('keeps the base border WIDTH alongside the dimmed border STYLE, as the scoped rule did', () => {
    // Different CSS properties, so the merge must keep both. If a future merge-configuration change ever collapsed these into one group, the dot would lose its `border-none` or its width silently.
    mountSubject({ mode: 'display', selectedId: 'A', compare: [other('Candidate', 'B')] });

    const classes = [...input('C').classList];
    expect(classes).toContain('border-lg');
    expect(classes).toContain('border-none');
  });
});

describe('QuestionChoices — answer mode', () => {
  it('case 2: every input is full size, undimmed and enabled', () => {
    mountSubject({ mode: 'answer', selectedId: 'A' });

    for (const id of ['A', 'B', 'C']) {
      expectClasses(input(id), { present: FULL_SIZE, absent: DIMMED });
      expect(input(id).disabled).toBe(false);
    }
  });
});

describe('QuestionChoices — a comparison', () => {
  const compare = [other('Ann Berg', 'B'), other('Carl Dahl', 'B'), other('Eva Frost', 'A')];

  it('takes an answer, with the others described on their choices', async () => {
    mountSubject({ mode: 'answer', selectedId: 'A', compare });

    expect(markersAt('A')).toEqual(['EF']);
    expect(markersAt('B')).toEqual(['AB', 'CD']);
    expect(answererAt('A')?.textContent?.trim()).toBe('Eva Frost');
    expect(answererAt('B')?.textContent?.trim()).toBe('Ann Berg, Carl Dahl');
    expect(input('C').hasAttribute('aria-describedby')).toBe(false);
    expectClasses(input('A'), { present: FULL_SIZE, absent: DIMMED });
    for (const id of ['B', 'C']) expectClasses(input(id), { present: OPEN_CIRCLE, absent: NOT_OPEN_CIRCLE });
    await expectNoAxeViolations(target);
  });

  it('shows the keyboard focus on the first marker over a choice the voter did not pick', () => {
    mountSubject({ mode: 'answer', selectedId: 'A', compare });

    function drawFocus(value: string): Array<boolean> {
      return [...input(value).closest('label')!.querySelectorAll('[data-testid="entity-selected-answer"]')].map(
        (marker) => marker.classList.contains('group-has-[input:focus-visible]/choice:outline-2')
      );
    }
    expect(drawFocus('A')).toEqual([false]);
    expect(drawFocus('B')).toEqual([true, false]);
  });

  it('picks the choice under a marker that is pressed', () => {
    const onChange = vi.fn();
    mountSubject({ mode: 'answer', selectedId: 'A', compare, onChange });

    input('B').closest('label')!.querySelector<HTMLElement>('[data-testid="entity-selected-answer"]')!.click();
    flushSync();

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ value: 'B' }));
  });

  it('names every choice in display mode, and none visibly with `showNames` off', () => {
    function isVisible(id: string): boolean {
      return !input(id).closest('label')!.querySelector('div')!.classList.contains('sr-only');
    }

    mountSubject({ mode: 'display', selectedId: 'A', compare });
    expect(['A', 'B', 'C'].map(isVisible)).toEqual([true, true, true]);

    mountSubject({ mode: 'display', selectedId: 'A', compare, showNames: false });
    expect(['A', 'B', 'C'].map(isVisible)).toEqual([false, false, false]);
    expect(input('B').closest('label')!.textContent).toContain('Choice B');
  });

  it('keeps the names of a list with `showNames` off', () => {
    mountSubject({
      question: question(OBJECT_TYPE.SingleChoiceCategoricalQuestion),
      mode: 'display',
      selectedId: 'A',
      compare,
      showNames: false
    });
    expect(input('B').closest('label')!.querySelector('div')!.classList).not.toContain('sr-only');
  });
});

describe('QuestionChoices — size and background', () => {
  it('draws the unpicked choices of a compact question as open circles in answer mode', () => {
    mountSubject({ mode: 'answer', selectedId: 'A', size: 'compact' });
    expectClasses(input('A'), { present: FULL_SIZE, absent: DIMMED });
    expectClasses(input('B'), { present: OPEN_CIRCLE, absent: NOT_OPEN_CIRCLE });
  });

  it('draws the unpicked checkboxes of a compact question as open squares in answer mode', () => {
    mountSubject({
      question: question(OBJECT_TYPE.MultipleChoiceCategoricalQuestion),
      mode: 'answer',
      selectedIds: ['A'],
      size: 'compact'
    });
    expectClasses(input('A'), { present: FULL_SIZE, absent: DIMMED });
    expectClasses(input('B'), { present: [...OPEN_CIRCLE, 'rounded-sm'], absent: NOT_OPEN_CIRCLE });
  });

  it.each([
    [undefined, 'base-100', 'base-200'],
    ['base-200', 'base-200', 'base-100'],
    ['base-300', 'base-300', 'base-100']
  ] as const)('takes the colours of a background given as %s', (given, background, line) => {
    mountSubject({ background: given });
    const { style } = target.querySelector('fieldset')!;
    expect(style.getPropertyValue('--radio-bg')).toBe(`var(--color-${background})`);
    expect(style.getPropertyValue('--line-bg')).toBe(`var(--color-${line})`);
  });
});

describe('QuestionChoices — display mode, multiple choice', () => {
  it('case 4: dims an unselected checkbox and gives it rounded-sm, leaving selected ones full size', () => {
    mountSubject({
      question: question(OBJECT_TYPE.MultipleChoiceCategoricalQuestion),
      mode: 'display',
      selectedIds: ['A'],
      compare: [other('Candidate', 'B')]
    });

    expectClasses(input('A'), { present: FULL_SIZE, absent: DIMMED });
    expectClasses(input('B'), { present: [...DIMMED, 'rounded-sm'], absent: FULL_SIZE });
    expect(markersAt('B')).toEqual(['C']);

    expectClasses(input('C'), { present: [...DIMMED, 'rounded-sm'], absent: FULL_SIZE });
  });
});

describe('QuestionChoices — the constraint of a multiple-choice question', () => {
  /** A multiple-choice question that takes two of its three choices. */
  function twoOfThree(): QuestionChoicesProps['question'] {
    return new MultipleChoiceCategoricalQuestion({
      data: {
        id: 'q1',
        type: QUESTION_TYPE.MultipleChoiceCategorical,
        name: 'A question',
        categoryId: 'X',
        choices: ['A', 'B', 'C'].map((id) => ({ id, label: `Choice ${id}` })),
        minSelections: 2,
        maxSelections: 2
      },
      root: new DataRoot()
    });
  }

  function helper(): HTMLElement {
    const found = target.querySelector<HTMLElement>('[data-testid="question-choice-helper"]');
    expect(found, 'expected the constraint sentence').not.toBeNull();
    return found!;
  }

  function toggle(value: string): void {
    input(value).click();
    flushSync();
  }

  it('is the description of the group of checkboxes, after one the caller passed', () => {
    mountSubject({ question: twoOfThree(), 'aria-describedby': 'caller-note' });
    const fieldset = target.querySelector('fieldset')!;
    const id = helper().id;
    expect(id).not.toBe('');
    expect(fieldset.getAttribute('aria-describedby')).toBe(`caller-note ${id}`);
  });

  it('describes nothing in display mode, where it is not rendered', () => {
    mountSubject({ question: twoOfThree(), mode: 'display', selectedIds: ['A'] });
    expect(target.querySelector('[data-testid="question-choice-helper"]')).toBeNull();
    expect(target.querySelector('fieldset')!.hasAttribute('aria-describedby')).toBe(false);
  });

  it('is drawn in the warning colour while the number chosen is outside it, where asked', () => {
    mountSubject({ question: twoOfThree(), warnUnmetConstraint: true });
    expect(helper().classList).toContain('text-warning');
    toggle('A');
    expect(helper().classList).toContain('text-warning');
    toggle('B');
    expect(helper().classList).not.toContain('text-warning');
    expect(helper().classList).toContain('text-secondary');
    toggle('C');
    expect(helper().classList).toContain('text-warning');
  });

  it('keeps its secondary colour whatever is chosen, unless asked', () => {
    mountSubject({ question: twoOfThree() });
    toggle('A');
    expect(helper().classList).not.toContain('text-warning');
    expect(helper().classList).toContain('text-secondary');
  });
});

describe('QuestionChoices — the layout of a scale', () => {
  /** An ordinal question with `count` choices. */
  function scale(count: number): QuestionChoicesProps['question'] {
    const choices = Array.from({ length: count }, (_, index) => ({
      id: String(index + 1),
      label: `Choice ${index + 1}`
    }));
    return { ...question(OBJECT_TYPE.SingleChoiceOrdinalQuestion), choices } as QuestionChoicesProps['question'];
  }

  /** The layout the fieldset's classes give: in a container narrower than 33rem, and from that up. */
  function layoutOf(): { narrow: string; wide: string } {
    const classes = [...target.querySelector('fieldset')!.classList];
    const narrow = classes.includes('auto-rows-fr') ? 'column' : 'row';
    return { narrow, wide: classes.includes('@choices:auto-cols-fr') ? 'row' : narrow };
  }

  it.each(['answer', 'display'] as const)('is a row at every width up to five choices in %s mode', (mode) => {
    mountSubject({ question: scale(5), mode });
    expect(layoutOf()).toEqual({ narrow: 'row', wide: 'row' });
  });

  it.each(['answer', 'display'] as const)('is a column in a narrow container above five choices in %s mode', (mode) => {
    mountSubject({ question: scale(6), mode });
    expect(target.querySelector('fieldset')!.parentElement!.classList).toContain('@container');
    expect(layoutOf()).toEqual({ narrow: 'column', wide: 'row' });
    expect(target.querySelectorAll('input')).toHaveLength(6);
  });

  it('is a column at every width above five choices in a comparison', () => {
    mountSubject({ question: scale(6), compare: [other('Ann Berg', '1')] });
    expect(layoutOf()).toEqual({ narrow: 'column', wide: 'column' });
  });

  it('follows an explicit variant at every width', () => {
    mountSubject({ question: scale(7), variant: 'horizontal' });
    expect(layoutOf()).toEqual({ narrow: 'row', wide: 'row' });
    mountSubject({ question: scale(7), variant: 'vertical' });
    expect(layoutOf()).toEqual({ narrow: 'column', wide: 'column' });
  });
});

describe('QuestionChoices — the radiogroup and its callbacks', () => {
  /** A four-choice ordinal question. */
  function fourChoices(): QuestionChoicesProps['question'] {
    return {
      objectType: OBJECT_TYPE.SingleChoiceOrdinalQuestion,
      id: 'q4',
      text: 'A question with four choices',
      choices: [
        { id: 'A', label: 'Choice A' },
        { id: 'B', label: 'Choice B' },
        { id: 'C', label: 'Choice C' },
        { id: 'D', label: 'Choice D' }
      ],
      customData: {}
    } as unknown as QuestionChoicesProps['question'];
  }

  /** Mount the four-choice question in answer mode with spies on every callback. */
  function mountWithSpies(props: Partial<QuestionChoicesProps> = {}) {
    const calls = new Array<string>();
    const onChange = vi.fn((d: { value?: unknown }) => calls.push(`change:${d.value}`));
    const onReselect = vi.fn((d: { value?: unknown }) => calls.push(`reselect:${d.value}`));
    const onConfirm = vi.fn((d: { value?: unknown }) => calls.push(`confirm:${d.value}`));
    mountSubject({ question: fourChoices(), mode: 'answer', onChange, onReselect, onConfirm, ...props });
    return { calls, onChange, onReselect, onConfirm };
  }

  /** Dispatch a key event on a radio, as the browser does on the focused one. */
  function key(radio: HTMLInputElement, type: 'keydown' | 'keyup', name: string): KeyboardEvent {
    const event = new KeyboardEvent(type, { key: name, bubbles: true, cancelable: true });
    radio.dispatchEvent(event);
    flushSync();
    return event;
  }

  /** Press and release a key on a radio. */
  function press(radio: HTMLInputElement, name: string): void {
    radio.focus();
    key(radio, 'keydown', name);
    key(document.activeElement as HTMLInputElement, 'keyup', name);
  }

  /** A pointer click on a radio, which carries a non-zero `detail`. */
  function click(radio: HTMLInputElement): void {
    radio.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    flushSync();
  }

  it('is a radiogroup named by the question in answer mode', () => {
    mountWithSpies();
    const group = target.querySelector('fieldset');
    expect(group?.getAttribute('role')).toBe('radiogroup');
    const labelId = group?.getAttribute('aria-labelledby');
    expect(labelId).toBeTruthy();
    expect(document.getElementById(labelId!)?.textContent).toBe('A question with four choices');
  });

  it('is a plain group in display mode', () => {
    mountSubject({ question: fourChoices(), mode: 'display', selectedId: 'A', compare: [other('X', 'B')] });
    expect(target.querySelector('fieldset')?.hasAttribute('role')).toBe(false);
  });

  it('is a plain group of checkboxes for a multiple-choice question', () => {
    mountSubject({ question: question(OBJECT_TYPE.MultipleChoiceCategoricalQuestion), mode: 'answer' });
    expect(target.querySelector('fieldset')?.hasAttribute('role')).toBe(false);
  });

  it('selects with the arrow keys, calling onChange once per move and never onConfirm', () => {
    const { onChange, onConfirm } = mountWithSpies({ selectedId: 'A' });
    input('A').focus();
    expect(key(input('A'), 'keydown', 'ArrowRight').defaultPrevented).toBe(true);
    expect(input('B').checked).toBe(true);
    expect(document.activeElement).toBe(input('B'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ value: 'B' }));
    key(input('B'), 'keyup', 'ArrowRight');
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('wraps with the arrow keys and jumps with Home and End', () => {
    const { onChange, onReselect, onConfirm } = mountWithSpies();
    input('A').focus();
    key(input('A'), 'keydown', 'ArrowLeft');
    expect(input('D').checked).toBe(true);
    key(input('D'), 'keydown', 'Home');
    expect(input('A').checked).toBe(true);
    key(input('A'), 'keydown', 'End');
    expect(input('D').checked).toBe(true);
    expect(onChange.mock.calls.map(([d]) => d.value)).toEqual(['D', 'A', 'D']);
    expect(onReselect).not.toHaveBeenCalled();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('confirms the chosen answer with Enter without changing it', () => {
    const { onChange, onReselect, onConfirm } = mountWithSpies({ selectedId: 'B' });
    press(input('B'), 'Enter');
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenLastCalledWith(expect.objectContaining({ value: 'B' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(onReselect).not.toHaveBeenCalled();
  });

  it('selects and then confirms an unchosen answer with Enter, changing it once', () => {
    const { calls } = mountWithSpies({ selectedId: 'A' });
    press(input('C'), 'Enter');
    expect(calls).toEqual(['change:C', 'confirm:C']);
  });

  it('selects and then confirms an unchosen answer with Space', () => {
    const { calls } = mountWithSpies({ selectedId: 'A' });
    input('C').focus();
    key(input('C'), 'keyup', ' ');
    expect(calls).toEqual(['change:C', 'confirm:C']);
  });

  it('confirms an answer chosen with the arrow keys with Space without changing it again', () => {
    const { calls } = mountWithSpies({ selectedId: 'A' });
    input('A').focus();
    key(input('A'), 'keydown', 'ArrowRight');
    key(input('B'), 'keyup', ' ');
    expect(calls).toEqual(['change:B', 'confirm:B']);
  });

  it('changes and confirms on a pointer click, and reselects and confirms on the chosen answer', () => {
    const { calls } = mountWithSpies({ selectedId: 'A' });
    click(input('D'));
    expect(calls).toEqual(['change:D', 'confirm:D']);
    calls.length = 0;
    click(input('A'));
    expect(calls).toEqual(['reselect:A', 'confirm:A']);
  });

  /** A click as assistive technology sends it, with no pointer and no key behind it. Like a browser's, it checks the radio. */
  function assistiveClick(node: HTMLElement): void {
    node.click();
    flushSync();
  }

  /** Wait for the task after the current one. */
  function nextTask(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  it('changes and confirms once on a click from assistive technology, on the radio or on its label', async () => {
    const { calls } = mountWithSpies({ selectedId: 'A' });
    assistiveClick(input('D'));
    expect(calls).toEqual(['change:D', 'confirm:D']);
    await nextTask();
    calls.length = 0;
    assistiveClick(input('C').closest('label')!);
    expect(calls).toEqual(['change:C', 'confirm:C']);
    await nextTask();
    calls.length = 0;
    assistiveClick(input('A'));
    expect(calls).toEqual(['reselect:A', 'confirm:A']);
  });

  it('confirms once when a pointer clicks the label, whose click the browser repeats on the radio', () => {
    const { calls } = mountWithSpies({ selectedId: 'A' });
    const label = input('D').closest('label')!;
    label.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
    flushSync();
    expect(input('D').checked).toBe(true);
    expect(calls).toEqual(['change:D', 'confirm:D']);
  });

  it.each(['before', 'after'])('confirms once with Space when the browser clicks %s the keyup', async (order) => {
    const { calls } = mountWithSpies({ selectedId: 'A' });
    input('C').focus();
    key(input('C'), 'keydown', ' ');
    if (order === 'before') assistiveClick(input('C'));
    key(input('C'), 'keyup', ' ');
    if (order === 'after') assistiveClick(input('C'));
    expect(calls).toEqual(['change:C', 'confirm:C']);
    await nextTask();
    assistiveClick(input('D'));
    expect(calls).toEqual(['change:C', 'confirm:C', 'change:D', 'confirm:D']);
  });

  it('answers a click VoiceOver sends while its Control and Option keys are held', () => {
    const { calls } = mountWithSpies({ selectedId: 'A' });
    input('A').focus();
    key(input('A'), 'keydown', 'Control');
    key(input('A'), 'keydown', 'Alt');
    assistiveClick(input('D'));
    expect(calls).toEqual(['change:D', 'confirm:D']);
  });

  it('calls nothing more when the keyboard focus leaves the group after an arrow move', async () => {
    const { calls } = mountWithSpies({ selectedId: 'A' });
    input('A').focus();
    key(input('A'), 'keydown', 'ArrowRight');
    key(input('B'), 'keydown', 'Tab');
    input('B').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    input('B').blur();
    await new Promise((resolve) => setTimeout(resolve, 80));
    flushSync();
    expect(calls).toEqual(['change:B']);
  });

  it('has no axe violations in answer mode', async () => {
    mountWithSpies({ selectedId: 'B' });
    await expectNoAxeViolations(target);
  });
});

describe('the same question twice on the page', () => {
  it('has its answer checked in both', () => {
    mountSubject({ mode: 'display', selectedId: 'A' });
    const first = input('A');
    mountSubject({ mode: 'display', selectedId: 'B' });
    expect(input('B').checked).toBe(true);
    expect(first.checked).toBe(true);
  });
});
