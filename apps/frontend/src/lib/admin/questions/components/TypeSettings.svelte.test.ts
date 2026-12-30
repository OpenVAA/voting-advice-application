/**
 * `TypeSettings.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters: each question type's own settings, named `settings.<key>` and filled from the stored values; the line for the types with none; nothing for the single-choice types; a setting's error on its field; the ranking note and its Set Most ranked button; and no axe violation for any type or the note.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { QuestionType } from '#lib/admin/questions/questionForm.ts';
import type { TypeSettingsProps } from './TypeSettings.type';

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

const { default: TypeSettings } = await import('./TypeSettings.svelte');

const S = 'adminApp.questions.editor.settings';

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(props: Partial<TypeSettingsProps> & { type: QuestionType }): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(TypeSettings, {
    target,
    props: { settings: {}, choiceCount: 3, ...props } as TypeSettingsProps
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function setting(root: ParentNode, key: string): HTMLInputElement | null {
  return root.querySelector<HTMLInputElement>(`[data-testid="admin-question-editor-setting-${key}"]`);
}

function labelOf(root: ParentNode, control: HTMLInputElement): string {
  return root.querySelector(`label[for="${control.id}"]`)?.textContent?.trim() ?? '';
}

function legend(root: ParentNode): string | undefined {
  return root.querySelector('fieldset > legend')?.textContent?.trim();
}

describe('TypeSettings', () => {
  it('text: a Long answer checkbox and a Maximum length of at least 1', async () => {
    const target = render({ type: 'text', settings: { longText: true, maxlength: '200' } });
    expect(legend(target)).toBe(`${S}.legend`);
    const longText = setting(target, 'longText')!;
    expect(longText.type).toBe('checkbox');
    expect(longText.name).toBe('settings.longText');
    expect(longText.checked).toBe(true);
    expect(labelOf(target, longText)).toContain(`${S}.longText`);
    expect(target.textContent).toContain(`${S}.longTextHint`);
    const maxlength = setting(target, 'maxlength')!;
    expect(maxlength.type).toBe('number');
    expect(maxlength.name).toBe('settings.maxlength');
    expect(maxlength.min).toBe('1');
    expect(maxlength.value).toBe('200');
    expect(labelOf(target, maxlength)).toContain(`${S}.maxlength`);
    await expectNoAxeViolations(target);
  });

  it('number: Lowest and Highest value in one row with the range hint', async () => {
    const target = render({ type: 'number', settings: { min: '0', max: '10' } });
    const min = setting(target, 'min')!;
    const max = setting(target, 'max')!;
    expect([min.name, max.name]).toEqual(['settings.min', 'settings.max']);
    expect([min.value, max.value]).toEqual(['0', '10']);
    expect([labelOf(target, min), labelOf(target, max)]).toEqual([`${S}.min`, `${S}.max`]);
    const row = min.closest('.flex-wrap')!;
    expect(row.classList.contains('gap-sm')).toBe(true);
    expect(row.contains(max)).toBe(true);
    const hint = [...target.querySelectorAll('p')].find((line) => line.textContent?.trim() === `${S}.rangeHint`)!;
    expect(hint).toBeDefined();
    expect(min.getAttribute('aria-describedby')?.split(' ')).toContain(hint.id);
    expect(max.getAttribute('aria-describedby')?.split(' ')).toContain(hint.id);
    await expectNoAxeViolations(target);
  });

  it('multipleText: Fewest and Most rows, each at least 1', async () => {
    const target = render({ type: 'multipleText', settings: { minItems: '', maxItems: '5' } });
    const min = setting(target, 'minItems')!;
    const max = setting(target, 'maxItems')!;
    expect([min.name, max.name]).toEqual(['settings.minItems', 'settings.maxItems']);
    expect([min.min, max.min]).toEqual(['1', '1']);
    expect([min.value, max.value]).toEqual(['', '5']);
    expect([labelOf(target, min), labelOf(target, max)]).toEqual([`${S}.minItems`, `${S}.maxItems`]);
    await expectNoAxeViolations(target);
  });

  it('multipleChoiceCategorical: Fewest choices from 0 and Most choices from 1, each with its hint', async () => {
    const target = render({ type: 'multipleChoiceCategorical', settings: { minSelections: '1', maxSelections: '' } });
    const min = setting(target, 'minSelections')!;
    const max = setting(target, 'maxSelections')!;
    expect([min.name, max.name]).toEqual(['settings.minSelections', 'settings.maxSelections']);
    expect([min.min, max.min]).toEqual(['0', '1']);
    expect([labelOf(target, min), labelOf(target, max)]).toEqual([`${S}.minSelections`, `${S}.maxSelections`]);
    expect(target.textContent).toContain(`${S}.minSelectionsHint`);
    expect(target.textContent).toContain(`${S}.maxSelectionsHint`);
    await expectNoAxeViolations(target);
  });

  it('preferenceOrder: Fewest and Most ranked, from 1 up to the number of choices, with the ranked hint', async () => {
    const target = render({ type: 'preferenceOrder', choiceCount: 5, settings: { minSelections: '2' } });
    const min = setting(target, 'minSelections')!;
    const max = setting(target, 'maxSelections')!;
    expect([min.name, max.name]).toEqual(['settings.minSelections', 'settings.maxSelections']);
    expect([min.min, max.min]).toEqual(['1', '1']);
    expect([min.max, max.max]).toEqual(['5', '5']);
    expect([min.value, max.value]).toEqual(['2', '']);
    expect([labelOf(target, min), labelOf(target, max)]).toEqual([`${S}.minRanked`, `${S}.maxRanked`]);
    expect(target.textContent).toContain(`${S}.rankedHint`);
    expect(target.querySelector('[data-testid="admin-question-editor-ranking-note"]')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('image: Largest file, a whole number of bytes up to 20 MiB, with its hint', async () => {
    const target = render({ type: 'image', settings: { maxUploadBytes: '1048576' } });
    const field = setting(target, 'maxUploadBytes')!;
    expect(field.name).toBe('settings.maxUploadBytes');
    expect([field.min, field.max, field.value]).toEqual(['1048576', '20971520', '1048576']);
    expect(labelOf(target, field)).toBe(`${S}.maxUploadBytes`);
    expect(target.textContent).toContain(`${S}.maxUploadBytesHint`);
    await expectNoAxeViolations(target);
  });

  it.each(['boolean', 'date'] as const)('%s: says the type has no settings, with no fieldset', async (type) => {
    const target = render({ type });
    expect(target.querySelector('fieldset')).toBeNull();
    expect(target.textContent?.trim()).toBe(`${S}.none`);
    await expectNoAxeViolations(target);
  });

  it.each(['singleChoiceOrdinal', 'singleChoiceCategorical'] as const)('%s: shows no settings', (type) => {
    const target = render({ type });
    expect(target.querySelector('fieldset')).toBeNull();
    expect(target.querySelector('input')).toBeNull();
    expect(target.textContent).not.toContain(`${S}.none`);
  });

  it('shows a setting error on its field', () => {
    const target = render({
      type: 'number',
      settings: { min: '1', max: 'x' },
      errors: [{ field: 'settings:max', code: 'notNumber' }]
    });
    const max = setting(target, 'max')!;
    expect(max.getAttribute('aria-invalid')).toBe('true');
    expect(max.closest('div')?.textContent).toContain('adminApp.questions.editor.errors.notNumber');
    expect(setting(target, 'min')!.getAttribute('aria-invalid')).toBeNull();
  });

  it('offers to set Most ranked to the stored count, focusing it and telling the form', async () => {
    const target = render({ type: 'preferenceOrder', choiceCount: 5, rankingNote: { storedChoiceCount: 4 } });
    const note = target.querySelector<HTMLElement>('[data-testid="admin-question-editor-ranking-note"]')!;
    expect(note.textContent).toContain(`${S}.rankingAddRefused{"count":4}`);
    const inputs = vi.fn();
    target.addEventListener('input', inputs);
    const set = [...note.querySelectorAll('button')].find(
      (control) => control.textContent?.trim() === `${S}.setMaxRanked{"count":4}`
    )!;
    expect(set).toBeDefined();
    await expectNoAxeViolations(target);
    set.click();
    await tick();
    flushSync();
    const max = setting(target, 'maxSelections')!;
    expect(max.value).toBe('4');
    expect(document.activeElement).toBe(max);
    expect(inputs).toHaveBeenCalledTimes(1);
    expect(inputs.mock.calls[0][0].target).toBe(max);
  });

  it('shows no ranking note on another type', () => {
    const target = render({ type: 'multipleChoiceCategorical', rankingNote: { storedChoiceCount: 4 } });
    expect(target.querySelector('[data-testid="admin-question-editor-ranking-note"]')).toBeNull();
  });
});
