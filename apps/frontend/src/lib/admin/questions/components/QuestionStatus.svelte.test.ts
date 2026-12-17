/**
 * `QuestionStatus.svelte`, mounted for real against a fake context whose `t` returns its key with its parameters: the word of each status beside a hidden icon, the readiness line of a draft that is not ready, no line for a ready draft or a published question, and no axe violation.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { QuestionStatusProps } from './QuestionStatus.type';

/** A language's name in a UI locale, as `Intl.DisplayNames` gives it. */
function lang(code: string, uiLocale = 'en'): string {
  return new Intl.DisplayNames([uiLocale], { type: 'language' }).of(code) ?? code;
}

/** The fake context's UI locale, which a test may change after mounting. */
const ui = $state({ locale: 'en' });

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t,
    get locale() {
      return ui.locale;
    }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false })
}));

const { QuestionStatus } = await import('./index');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  ui.locale = 'en';
});

function render(props: Partial<QuestionStatusProps> = {}): HTMLElement {
  const target = document.createElement('div');
  document.body.append(target);
  const component = mount(QuestionStatus, {
    target,
    props: { status: 'visible', reasons: [], id: 'q1-readiness', ...props }
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

const S = 'adminApp.questions.status';

describe('QuestionStatus', () => {
  it('reads Visible to voters beside a hidden icon', async () => {
    const target = render({ status: 'visible' });
    expect(target.textContent?.trim()).toBe(`${S}.visible`);
    const icon = target.querySelector('svg');
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
    expect(target.querySelector('#q1-readiness')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('reads Draft and has no readiness line when the draft is ready', async () => {
    const target = render({ status: 'draft' });
    expect(target.textContent?.trim()).toBe(`${S}.draft`);
    expect(target.querySelector('#q1-readiness')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('reads that a published question is hidden by its draft category, with no readiness line even with reasons', async () => {
    const target = render({ status: 'hiddenByCategory', reasons: [{ code: 'choicesTooFew' }] });
    expect(target.textContent?.trim()).toBe(`${S}.hiddenByCategory`);
    expect(target.querySelector('#q1-readiness')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('shows the readiness line of a draft that is not ready, its languages named and its icon hidden', async () => {
    const target = render({ status: 'draft', reasons: [{ code: 'nameMissing', locales: ['fi', 'sv'] }] });
    const line = target.querySelector<HTMLElement>('#q1-readiness');
    expect(line).not.toBeNull();
    expect(line?.textContent?.trim()).toBe(
      `adminApp.questions.readiness.notReady{"reasons":"adminApp.questions.readiness.nameMissing{\\"languages\\":\\"${lang('fi')} and ${lang('sv')}\\"}"}`
    );
    expect(line?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    await expectNoAxeViolations(target);
  });

  it('names the languages again in the new UI locale when it changes', () => {
    const target = render({ status: 'draft', reasons: [{ code: 'nameMissing', locales: ['fi', 'sv'] }] });
    ui.locale = 'fi';
    flushSync();
    const text = target.querySelector<HTMLElement>('#q1-readiness')?.textContent ?? '';
    expect(text).toContain(lang('fi', 'fi'));
    expect(text).toContain(lang('sv', 'fi'));
    expect(text).not.toContain(lang('fi'));
  });

  it('never shows a readiness line for a visible question', () => {
    const target = render({ status: 'visible', reasons: [{ code: 'choicesTooFew' }] });
    expect(target.querySelector('#q1-readiness')).toBeNull();
  });
});
