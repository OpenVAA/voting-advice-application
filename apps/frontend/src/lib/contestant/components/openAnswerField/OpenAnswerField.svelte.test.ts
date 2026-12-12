/**
 * `OpenAnswerField`: a single-row field named and placeholdered by its label while the open answer holds no text, which turns into the full `Input` field on the first character typed, keeping focus and the caret, and reports that character; an answer with text shows the full field from the start. Messages are their keys.
 *
 * The compact field's placeholder is its only visible label, and axe does not measure placeholder contrast, so the theme colour it is drawn in is measured here against both fills the field takes, in both themes.
 */

import { staticSettings } from '@openvaa/app-shared';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { calcContrast } from '#lib/utils/color/adjustContrast.ts';
import { parseColorString } from '#lib/utils/color/parseColorString.ts';
import type { OpenAnswerFieldProps } from './OpenAnswerField.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en', 'fi'],
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const { OpenAnswerField } = await import('.');

const COMPACT = '[data-testid="open-answer-field-compact"]';
const TOGGLE = '[data-testid="multilingual-toggle"]';

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(props: Partial<OpenAnswerFieldProps> = {}): { onChange: ReturnType<typeof vi.fn> } {
  const onChange = vi.fn();
  target = document.createElement('div');
  document.body.appendChild(target);
  component = mount(OpenAnswerField, {
    target,
    props: { id: 'oa', label: 'Arguments', onChange, ...props }
  });
  flushSync();
  return { onChange };
}

/** Type `text` into the compact field at once, as a single input event. */
function typeIntoCompact(text: string): void {
  const compact = target.querySelector<HTMLTextAreaElement>(COMPACT)!;
  compact.focus();
  compact.value = text;
  compact.setSelectionRange(text.length, text.length);
  compact.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('OpenAnswerField', () => {
  it('is a single row named by its label, with the label as its placeholder and no translations, while the answer holds no text', () => {
    render({ value: { en: '  ' } });
    const compact = target.querySelector<HTMLTextAreaElement>(COMPACT);
    expect(compact?.getAttribute('rows')).toBe('1');
    expect(compact?.getAttribute('aria-label')).toBe('Arguments');
    expect(compact?.getAttribute('placeholder')).toBe('Arguments');
    expect(target.querySelector(TOGGLE)).toBeNull();
    expect(target.querySelector('#oa-en')).toBeNull();
  });

  it.each(['light', 'dark'] as const)(
    'draws the compact placeholder in the secondary colour, at least 4.5:1 on either fill in the %s theme',
    (theme) => {
      render();
      expect(target.querySelector(COMPACT)?.classList).toContain('placeholder:text-secondary');
      const colors = staticSettings.colors[theme];
      const placeholder = parseColorString(colors.secondary)!;
      for (const fill of [colors['base-300'], colors['base-100']])
        expect(
          calcContrast(placeholder, parseColorString(fill)!).contrast,
          `secondary on ${fill}`
        ).toBeGreaterThanOrEqual(4.5);
    }
  );

  it('turns into the full multilingual field on the first character, with focus and the caret in it, and reports the character', async () => {
    const { onChange } = render();
    typeIntoCompact('H');
    await tick();
    flushSync();
    expect(target.querySelector(COMPACT)).toBeNull();
    const field = target.querySelector<HTMLTextAreaElement>('#oa-en')!;
    expect(field).not.toBeNull();
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe('H');
    expect(field.selectionStart).toBe(1);
    expect(target.querySelector(TOGGLE)).not.toBeNull();
    expect(onChange).toHaveBeenCalledWith({ en: 'H' });
  });

  it('turns into a single-language field where the field is not multilingual', async () => {
    const { onChange } = render({ multilingual: false });
    typeIntoCompact('Hi');
    await tick();
    flushSync();
    const field = target.querySelector<HTMLTextAreaElement>('textarea#oa')!;
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe('Hi');
    expect(onChange).toHaveBeenCalledWith('Hi');
  });

  it('shows the full field from the start while the answer holds text', () => {
    render({ value: { en: 'Because' } });
    expect(target.querySelector(COMPACT)).toBeNull();
    expect(target.querySelector<HTMLTextAreaElement>('#oa-en')?.value).toBe('Because');
  });
});
