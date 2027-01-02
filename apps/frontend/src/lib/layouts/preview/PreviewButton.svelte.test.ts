/**
 * The Preview button: closed until pressed, a card that names why the public does not see the app and leads to the Admin App, Escape closes it and returns focus, and the arrow keys and "Move to the other side" move it.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { previewPlace } from './previewPlace.svelte';
import type { AppPreview } from '#lib/preview/preview.ts';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t: (key: string) => key,
    locale: 'en',
    locales: ['en'],
    translate: (value: unknown) => (typeof value === 'string' ? value : ''),
    darkMode: false
  })
}));

const { default: PreviewButton } = await import('./PreviewButton.svelte');

let component: ReturnType<typeof mount> | undefined;

function render(
  _component: unknown,
  props: { reason: 'closed' | 'maintenance'; app: 'voter' | 'contestant'; preview: AppPreview }
): void {
  component = mount(PreviewButton, { target: document.body, props });
  flushSync();
}

function byTestId(id: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  if (!found) throw new Error(`No element with the test id ${id}`);
  return found;
}

function click(element: HTMLElement): void {
  element.click();
  flushSync();
}

function keyDown(element: HTMLElement, key: string): void {
  element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  flushSync();
}

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.innerHTML = '';
});

const PROPS = {
  reason: 'closed',
  app: 'voter',
  preview: { by: 'grant', voterAppOpenWithoutPreview: false, adminHref: '/admin' }
} as const;

beforeEach(() => {
  previewPlace.side = 'end';
  previewPlace.height = 0.7;
});

describe('PreviewButton', () => {
  it('opens a card that says why and leads to the Admin App', () => {
    render(PreviewButton, PROPS);
    const button = byTestId('preview-button');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(byTestId('preview-card').hidden).toBe(true);

    click(button);

    expect(button.getAttribute('aria-expanded')).toBe('true');
    const card = byTestId('preview-card');
    expect(card.hidden).toBe(false);
    expect(card.textContent).toContain('preview.title.voter');
    expect(card.textContent).toContain('preview.others.closed');
    expect(card.textContent).toContain('preview.why.grant');
    expect(byTestId('preview-leave').getAttribute('href')).toBe('/admin');
  });

  it('has no axe violation, closed or open', async () => {
    render(PreviewButton, PROPS);
    await expectNoAxeViolations(document.body);
    click(byTestId('preview-button'));
    await expectNoAxeViolations(document.body);
  });

  it('says a link let the visitor in, and leads nowhere, for a preview by a link', () => {
    render(PreviewButton, { ...PROPS, preview: { by: 'link', voterAppOpenWithoutPreview: false } });
    click(byTestId('preview-button'));
    expect(byTestId('preview-card').textContent).toContain('preview.why.link');
    expect(document.querySelector('[data-testid="preview-leave"]')).toBeNull();
  });

  it('titles the card by maintenance whichever app is shown', () => {
    render(PreviewButton, { ...PROPS, reason: 'maintenance', app: 'contestant' });
    click(byTestId('preview-button'));
    const text = byTestId('preview-card').textContent;
    expect(text).toContain('preview.title.maintenance');
    expect(text).toContain('preview.others.maintenance');
  });

  it('closes on Escape and returns focus to the button', () => {
    render(PreviewButton, PROPS);
    const button = byTestId('preview-button');
    click(button);
    keyDown(byTestId('preview-move'), 'Escape');
    expect(byTestId('preview-card').hidden).toBe(true);
    expect(document.activeElement).toBe(button);
  });

  it('moves with the arrow keys and with the card\u2019s button', () => {
    render(PreviewButton, PROPS);
    const button = byTestId('preview-button');
    keyDown(button, 'ArrowLeft');
    expect(previewPlace.side).toBe('start');
    expect(byTestId('preview').classList.contains('start')).toBe(true);
    keyDown(button, 'ArrowUp');
    expect(previewPlace.height).toBeCloseTo(0.6);

    click(button);
    click(byTestId('preview-move'));
    expect(previewPlace.side).toBe('end');
  });
});
