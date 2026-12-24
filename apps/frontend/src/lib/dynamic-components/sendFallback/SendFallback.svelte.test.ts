/**
 * `SendFallback`, mounted for real: the alert takes focus, Copy copies exactly the text or selects it when the clipboard is refused, and a message too long for the email link is said to be shortened.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const { SendFallback } = await import('.');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  vi.unstubAllGlobals();
});

/** Mount the block and return the element it was mounted into. */
function render(props: Record<string, unknown> = {}): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(SendFallback, {
    target,
    props: { message: 'Sending failed.', text: 'My text', subject: 'Help', to: 'help@example.org', ...props } as never
  });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

/** Stub the clipboard with the given `writeText`. */
function stubClipboard(writeText: (text: string) => Promise<void>): void {
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
}

/** Let the pending promise callbacks run and the DOM update. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  await tick();
  flushSync();
}

describe('SendFallback', () => {
  it('draws the visible edge of its text field', () => {
    expect(render().querySelector('[data-testid="send-fallback-text"]')?.classList).toContain('vaa-control-edge');
  });

  it('moves focus to its alert', () => {
    const target = render();

    const alert = target.querySelector('[role="alert"]');
    expect(alert?.textContent).toBe('Sending failed.');
    expect(document.activeElement).toBe(alert);
  });

  it('copies exactly the text and says so', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    stubClipboard(writeText);
    const target = render({ text: 'Line one\n  indented', extra: ['Rating 4 of 5'] });

    const copy = target.querySelector<HTMLButtonElement>('[data-testid="send-fallback-copy"]')!;
    expect(copy.getAttribute('type')).toBe('button');
    copy.click();
    await settle();

    expect(writeText).toHaveBeenCalledWith('Line one\n  indented');
    expect(target.querySelector('[role="status"]')!.textContent).toContain('components.sendFallback.copied');
  });

  it('selects the text and says it was not copied when the clipboard is refused', async () => {
    stubClipboard(() => Promise.reject(new Error('Denied')));
    const target = render({ text: 'Select me' });

    target.querySelector<HTMLButtonElement>('[data-testid="send-fallback-copy"]')!.click();
    await settle();

    const field = target.querySelector<HTMLTextAreaElement>('[data-testid="send-fallback-text"]')!;
    expect(document.activeElement).toBe(field);
    expect(field.selectionStart).toBe(0);
    expect(field.selectionEnd).toBe('Select me'.length);
    expect(target.querySelector('[role="status"]')!.textContent).toBe('components.sendFallback.copyFailed');
  });

  it('says when the email holds only the beginning of a long text', () => {
    const target = render({ text: 'x'.repeat(3000) });

    expect(target.querySelector('[data-testid="send-fallback-truncated"]')).not.toBeNull();
    const href = target.querySelector('[data-testid="send-fallback-mailto"]')!.getAttribute('href')!;
    expect(href.length).toBeLessThanOrEqual(1900);
  });

  it('does not speak of shortening when the text fits', () => {
    const target = render();

    expect(target.querySelector('[data-testid="send-fallback-truncated"]')).toBeNull();
    const link = target.querySelector('[data-testid="send-fallback-mailto"]')!;
    expect(link.hasAttribute('target')).toBe(false);
  });

  it('shows no email link without an address', () => {
    const target = render({ to: '' });

    expect(target.querySelector('[data-testid="send-fallback-mailto"]')).toBeNull();
    expect(target.querySelector('[data-testid="send-fallback-copy"]')).not.toBeNull();
  });

  it('with the caller field shows none of its own and selects that one when the clipboard is refused', async () => {
    stubClipboard(() => Promise.reject(new Error('Denied')));
    const field = document.createElement('textarea');
    field.value = 'Caller text';
    document.body.appendChild(field);
    teardown.push(() => field.remove());
    const target = render({ text: 'Caller text', textField: field });

    expect(target.querySelector('[data-testid="send-fallback-text"]')).toBeNull();
    target.querySelector<HTMLButtonElement>('[data-testid="send-fallback-copy"]')!.click();
    await settle();

    expect(document.activeElement).toBe(field);
    expect(field.selectionEnd).toBe('Caller text'.length);
  });

  it('leaves focus where it is when told not to take it', () => {
    const target = render({ focusOnMount: false });

    expect(document.activeElement).not.toBe(target.querySelector('[role="alert"]'));
  });

  it('has no axe violation', async () => {
    const target = render({ text: 'x'.repeat(3000) });

    await expectNoAxeViolations(target);
  });
});
