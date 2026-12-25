/**
 * `AdminDialog.svelte`: the native dialog it opens, its initial focus, its action row, Escape and the backdrop, the focus it returns to the opener, the hold while a confirm runs and the refusal banner.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs, pressEscape } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { AdminDialogProps } from './AdminDialog.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

const AdminDialog = (await import('./AdminDialog.svelte')).default;

const TEST_ID = 'dialog';
const CONFIRM = 'dialog-confirm';
const CANCEL = 'dialog-cancel';

const formBody = createRawSnippet(() => ({
  render: () =>
    '<div><label for="body-input">Name</label><input id="body-input" type="text" />' +
    '<label for="body-second">Other</label><input id="body-second" type="text" /></div>'
}));

const textBody = createRawSnippet(() => ({
  render: () => '<p>The row will be removed.</p>'
}));

let restoreDialogs: () => void;
let teardown: Array<() => void> = [];

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
});

afterAll(() => restoreDialogs());

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  vi.useRealTimers();
});

type Rendered = {
  target: HTMLElement;
  opener: HTMLButtonElement;
  component: { openModal: () => void; closeModal: () => void };
  props: AdminDialogProps;
};

/** Mount the dialog beside a button that opens it, with reactive props. */
function render(initial: Partial<AdminDialogProps> = {}): Rendered {
  const target = document.body.appendChild(document.createElement('div'));
  const opener = target.appendChild(document.createElement('button'));
  opener.textContent = 'Open';
  const props = $state<AdminDialogProps>({
    title: 'Edit the row',
    confirmLabel: 'Save',
    confirmTestId: CONFIRM,
    cancelTestId: CANCEL,
    'data-testid': TEST_ID,
    children: formBody,
    ...initial
  } as AdminDialogProps);
  const component = mount(AdminDialog, { target, props }) as unknown as Rendered['component'];
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return { target, opener, component, props };
}

/** Focus the opener, open the dialog and let its initial focus land. */
function open({ opener, component }: Rendered): void {
  opener.focus();
  component.openModal();
  flushSync();
  vi.advanceTimersByTime(1000);
  flushSync();
}

function dialogOf(target: HTMLElement): HTMLDialogElement {
  const dialog = target.querySelector<HTMLDialogElement>(`[data-testid="${TEST_ID}"]`);
  expect(dialog).not.toBeNull();
  return dialog!;
}

function byTestId<TElement extends HTMLElement = HTMLElement>(target: HTMLElement, testId: string): TElement {
  const element = target.querySelector<TElement>(`[data-testid="${testId}"]`);
  expect(element, testId).not.toBeNull();
  return element!;
}

/** Run axe, which schedules its own timers, on real ones. */
async function expectAccessible(target: HTMLElement): Promise<void> {
  vi.useRealTimers();
  await expectNoAxeViolations(target);
}

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) await tick();
  flushSync();
}

describe('AdminDialog', () => {
  it('opens a native dialog named by its title, with no alertdialog role', () => {
    const rendered = render();
    open(rendered);
    const dialog = dialogOf(rendered.target);
    expect(dialog).toBeInstanceOf(HTMLDialogElement);
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('aria-label')).toBe('Edit the row');
    expect(dialog.querySelector('h2')?.textContent).toBe('Edit the row');
    expect(rendered.target.querySelector('[role="alertdialog"]')).toBeNull();
    expect(dialog.getAttribute('role')).toBeNull();
  });

  it('focuses the first control of the body', () => {
    const rendered = render();
    open(rendered);
    expect(document.activeElement?.id).toBe('body-input');
  });

  it('focuses the element named by autofocusId', () => {
    const rendered = render({ autofocusId: 'body-second' });
    open(rendered);
    expect(document.activeElement?.id).toBe('body-second');
  });

  it('focuses the primary action when the body has no control', () => {
    const rendered = render({ children: textBody });
    open(rendered);
    expect(document.activeElement).toBe(byTestId(rendered.target, CONFIRM));
  });

  it('puts the primary action before Cancel', () => {
    const rendered = render();
    open(rendered);
    const confirm = byTestId(rendered.target, CONFIRM);
    const cancel = byTestId(rendered.target, CANCEL);
    expect(confirm.textContent).toContain('Save');
    expect(cancel.textContent).toContain('common.cancel');
    expect(confirm.compareDocumentPosition(cancel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('lets the body shrink and scroll, with the actions outside the body', () => {
    const rendered = render();
    open(rendered);
    const body = byTestId(rendered.target, 'admin-dialog-body');
    expect(body.querySelector('#body-input')).not.toBeNull();
    expect(body.contains(byTestId(rendered.target, CONFIRM))).toBe(false);
    expect(body.contains(byTestId(rendered.target, CANCEL))).toBe(false);
    expect(body.classList).toContain('min-h-0');
    expect(body.classList).toContain('overflow-y-auto');
  });

  it('does not close on a backdrop click, closes on Escape and runs onClose', () => {
    const onClose = vi.fn();
    const rendered = render({ onClose });
    open(rendered);
    const dialog = dialogOf(rendered.target);
    expect(dialog.querySelector('.modal-backdrop')).toBeNull();
    dialog.click();
    flushSync();
    expect(dialog.open).toBe(true);
    pressEscape();
    expect(dialog.open).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('returns focus to the opener on Escape', () => {
    const rendered = render();
    open(rendered);
    expect(document.activeElement).not.toBe(rendered.opener);
    pressEscape();
    expect(document.activeElement).toBe(rendered.opener);
  });

  it('returns focus to the opener on Cancel', () => {
    const rendered = render();
    open(rendered);
    byTestId(rendered.target, CANCEL).click();
    flushSync();
    expect(dialogOf(rendered.target).open).toBe(false);
    expect(document.activeElement).toBe(rendered.opener);
  });

  it('does not throw when the opener is gone on close', () => {
    const rendered = render();
    open(rendered);
    rendered.opener.remove();
    expect(() => pressEscape()).not.toThrow();
    expect(dialogOf(rendered.target).open).toBe(false);
  });

  it('holds open while the confirm runs, then shows a refusal and stays open', async () => {
    const { promise, resolve } = Promise.withResolvers<string | void>();
    const onConfirm = vi.fn(() => promise);
    const rendered = render({ onConfirm });
    open(rendered);
    const dialog = dialogOf(rendered.target);
    byTestId(rendered.target, CONFIRM).click();
    flushSync();
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(byTestId<HTMLButtonElement>(rendered.target, CONFIRM).disabled).toBe(true);
    expect(byTestId(rendered.target, CONFIRM).textContent).toContain('common.loading');
    expect(byTestId<HTMLButtonElement>(rendered.target, CANCEL).disabled).toBe(true);
    pressEscape();
    expect(dialog.open).toBe(true);
    await expectAccessible(rendered.target);

    resolve('The row changed meanwhile.');
    await settle();
    expect(dialog.open).toBe(true);
    const alert = dialog.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('The row changed meanwhile.');
    expect(alert?.querySelector('.border-error')).not.toBeNull();
    const body = alert?.parentElement;
    expect(body?.firstElementChild).toBe(alert);
    expect(byTestId<HTMLButtonElement>(rendered.target, CANCEL).disabled).toBe(false);
  });

  it('closes when the confirm resolves with nothing and returns focus', async () => {
    const { promise, resolve } = Promise.withResolvers<string | void>();
    const rendered = render({ onConfirm: () => promise });
    open(rendered);
    byTestId(rendered.target, CONFIRM).click();
    flushSync();
    resolve();
    await settle();
    expect(dialogOf(rendered.target).open).toBe(false);
    expect(document.activeElement).toBe(rendered.opener);
  });

  it('stays open without a refusal when the confirm answers false', async () => {
    const rendered = render({ onConfirm: async () => false as const });
    open(rendered);
    byTestId(rendered.target, CONFIRM).click();
    await settle();
    const dialog = dialogOf(rendered.target);
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('[role="alert"] .border-error')).toBeNull();
    expect(byTestId<HTMLButtonElement>(rendered.target, CONFIRM).disabled).toBe(false);
  });

  it('closes at once on a synchronous confirm', () => {
    const onConfirm = vi.fn();
    const rendered = render({ onConfirm });
    open(rendered);
    byTestId(rendered.target, CONFIRM).click();
    flushSync();
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(dialogOf(rendered.target).open).toBe(false);
  });

  it('clears a refusal when opened again', async () => {
    const rendered = render({ onConfirm: async () => 'Refused.' });
    open(rendered);
    byTestId(rendered.target, CONFIRM).click();
    await settle();
    expect(dialogOf(rendered.target).querySelector('[role="alert"]')).not.toBeNull();
    rendered.component.closeModal();
    flushSync();
    open(rendered);
    expect(dialogOf(rendered.target).querySelector('[role="alert"]')).toBeNull();
  });

  it('shows the error prop as the refusal banner', () => {
    const rendered = render({ error: 'Saving failed.' });
    open(rendered);
    expect(dialogOf(rendered.target).querySelector('[role="alert"]')?.textContent).toContain('Saving failed.');
  });

  it('holds open on the pending prop', () => {
    const rendered = render({ pending: true });
    open(rendered);
    pressEscape();
    expect(dialogOf(rendered.target).open).toBe(true);
    expect(byTestId<HTMLButtonElement>(rendered.target, CANCEL).disabled).toBe(true);
  });

  it('has no axe violations when open with a form body', async () => {
    const rendered = render();
    open(rendered);
    await expectAccessible(rendered.target);
  });
});
