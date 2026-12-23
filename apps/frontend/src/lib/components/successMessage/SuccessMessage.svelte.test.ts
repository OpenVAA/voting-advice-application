/**
 * The inline variant of `SuccessMessage` shows its emoji before the sentence but speaks the sentence alone.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    locale: 'en',
    locales: ['en'],
    t: (key: string) => key,
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const { SuccessMessage } = await import('.');

/** The emoji as the mocked `t` renders it. */
const EMOJI = 'dynamic.success.heroEmoji';
const SENTENCE = 'Password updated.';

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target.remove();
});

describe('an inline success message', () => {
  it('shows the emoji before the sentence and hides it from assistive technology', () => {
    target = document.body.appendChild(document.createElement('div'));
    component = mount(SuccessMessage, { target, props: { inline: true, message: SENTENCE } });
    flushSync();

    const sentence = target.querySelector<HTMLElement>('.text-success')!;
    expect(sentence.textContent?.trim()).toBe(`${EMOJI} ${SENTENCE}`);
    expect(sentence.querySelector('[aria-hidden="true"]')?.textContent).toBe(EMOJI);
  });
});
