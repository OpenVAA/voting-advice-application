/**
 * `ConfirmDialog.svelte`: the initial focus and confirm colour with and without `destructive`, the consequence and test ids, and the type-to-confirm field that keeps the confirm disabled until its text matches the phrase.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { ConfirmDialogProps } from './ConfirmDialog.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

const ConfirmDialog = (await import('./ConfirmDialog.svelte')).default;

const TEST_ID = 'confirm-dialog';
const CONFIRM = 'confirm-dialog-confirm';
const CANCEL = 'confirm-dialog-cancel';
const PHRASE = 'Q-007';

const consequence = createRawSnippet(() => ({
  render: () => '<p data-testid="consequence">The question and its answers will be deleted.</p>'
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
  component: { openModal: () => void; closeModal: () => void };
};

/** Mount the dialog, open it and let its initial focus land. */
function renderOpen(initial: Partial<ConfirmDialogProps> = {}): Rendered {
  const target = document.body.appendChild(document.createElement('div'));
  const props = {
    title: 'Delete the question?',
    confirmLabel: 'Delete',
    onConfirm: vi.fn(),
    confirmTestId: CONFIRM,
    cancelTestId: CANCEL,
    'data-testid': TEST_ID,
    children: consequence,
    ...initial
  } as ConfirmDialogProps;
  const component = mount(ConfirmDialog, { target, props }) as unknown as Rendered['component'];
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  const rendered = { target, component };
  open(rendered);
  return rendered;
}

function open({ component }: Rendered): void {
  component.openModal();
  flushSync();
  vi.advanceTimersByTime(1000);
  flushSync();
}

function byTestId<TElement extends HTMLElement = HTMLElement>(target: HTMLElement, testId: string): TElement {
  const element = target.querySelector<TElement>(`[data-testid="${testId}"]`);
  expect(element, testId).not.toBeNull();
  return element!;
}

function phraseField(target: HTMLElement): HTMLInputElement {
  const field = target.querySelector<HTMLInputElement>('dialog input[type="text"]');
  expect(field).not.toBeNull();
  return field!;
}

function type(field: HTMLInputElement, text: string): void {
  field.value = text;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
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

describe('ConfirmDialog', () => {
  it('focuses the confirm button and keeps the main colour by default', async () => {
    const { target } = renderOpen();
    const confirm = byTestId(target, CONFIRM);
    expect(document.activeElement).toBe(confirm);
    expect(confirm.className).toContain('btn-primary');
    expect(confirm.className).not.toContain('btn-warning');
    await expectAccessible(target);
  });

  it('focuses Cancel and colours the confirm as a warning when destructive', async () => {
    const { target } = renderOpen({ destructive: true });
    expect(document.activeElement).toBe(byTestId(target, CANCEL));
    expect(byTestId(target, CONFIRM).className).toContain('btn-warning');
    await expectAccessible(target);
  });

  it('renders the consequence, the confirm label and the test ids', () => {
    const { target } = renderOpen();
    const dialog = byTestId(target, TEST_ID);
    expect(dialog.tagName).toBe('DIALOG');
    expect(dialog.querySelector('[data-testid="consequence"]')?.textContent).toContain('will be deleted');
    expect(byTestId(target, CONFIRM).textContent).toContain('Delete');
    expect(byTestId(target, CANCEL).textContent).toContain('common.cancel');
    expect(target.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('asks for the phrase in a focused field and keeps the confirm disabled with a stated reason', async () => {
    const onConfirm = vi.fn();
    const { target } = renderOpen({ typeToConfirm: PHRASE, onConfirm });
    const field = phraseField(target);
    expect(document.activeElement).toBe(field);
    expect(field.getAttribute('autocomplete')).toBe('off');
    expect(field.getAttribute('spellcheck')).toBe('false');
    const label = target.querySelector(`label[for="${field.id}"]`);
    expect(label?.textContent).toContain(
      `adminApp.components.confirmDialog.typeToConfirm.label${JSON.stringify({ phrase: PHRASE })}`
    );

    const confirm = byTestId(target, CONFIRM);
    expect(confirm.getAttribute('aria-disabled')).toBe('true');
    const reasonId = confirm.getAttribute('aria-describedby');
    const reason = reasonId ? document.getElementById(reasonId) : null;
    expect(reason?.textContent).toBe('adminApp.components.confirmDialog.typeToConfirm.reason');
    expect(reason?.className).toContain('small-info');

    confirm.click();
    flushSync();
    expect(onConfirm).not.toHaveBeenCalled();
    expect(byTestId<HTMLDialogElement>(target, TEST_ID).open).toBe(true);
    await expectAccessible(target);
  });

  it('matches the phrase case-sensitively', () => {
    const onConfirm = vi.fn();
    const { target } = renderOpen({ typeToConfirm: PHRASE, onConfirm });
    type(phraseField(target), 'q-007');
    const confirm = byTestId(target, CONFIRM);
    expect(confirm.getAttribute('aria-disabled')).toBe('true');
    confirm.click();
    flushSync();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('matches the phrase after trimming and then confirms', async () => {
    const onConfirm = vi.fn();
    const { target } = renderOpen({ typeToConfirm: PHRASE, onConfirm });
    type(phraseField(target), `  ${PHRASE} `);
    const confirm = byTestId(target, CONFIRM);
    expect(confirm.getAttribute('aria-disabled')).toBeNull();
    await expectAccessible(target);
    confirm.click();
    flushSync();
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(byTestId<HTMLDialogElement>(target, TEST_ID).open).toBe(false);
  });

  it('clears the typed text when opened again', () => {
    const rendered = renderOpen({ typeToConfirm: PHRASE });
    type(phraseField(rendered.target), PHRASE);
    rendered.component.closeModal();
    flushSync();
    open(rendered);
    expect(phraseField(rendered.target).value).toBe('');
    expect(byTestId(rendered.target, CONFIRM).getAttribute('aria-disabled')).toBe('true');
  });

  it('stays open with the refusal banner when the confirm refuses', async () => {
    const { target } = renderOpen({ onConfirm: async () => 'The question has answers.' });
    byTestId(target, CONFIRM).click();
    await settle();
    const dialog = byTestId<HTMLDialogElement>(target, TEST_ID);
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('The question has answers.');
  });
});
