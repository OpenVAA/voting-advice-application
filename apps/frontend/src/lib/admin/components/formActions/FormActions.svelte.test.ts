/**
 * `FormActions.svelte`: when the bar is shown; the order of the messages, the state and Cancel + Save; Cancel as a link or a button; Save's type, loading and focusable disabled state; the status, the errors and what is unsaved; the sticky root and the capped message area.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { FormActionsProps } from './FormActions.type';

function t(key: string): string {
  return key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

const FormActions = (await import('./FormActions.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

const IDS = { submitTestId: 'save', cancelTestId: 'cancel', statusTestId: 'status', 'data-testid': 'actions' };

/** Mount the row with reactive props and return its target and the props. */
async function render(initial: Partial<FormActionsProps>): Promise<{ target: HTMLElement; props: FormActionsProps }> {
  const target = document.body.appendChild(document.createElement('div'));
  const props = $state({ submitLabel: 'Save', ...IDS, ...initial } as FormActionsProps);
  const component = mount(FormActions, { target, props });
  flushSync();
  await tick();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return { target, props };
}

function byTestId<TElement extends HTMLElement = HTMLElement>(target: HTMLElement, id: string): TElement | null {
  return target.querySelector<TElement>(`[data-testid="${id}"]`);
}

function follows(a: Node, b: Node): boolean {
  return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
}

describe('FormActions', () => {
  it('renders a labelled group with the messages, the status and then Cancel before Save, the reason as Save’s tooltip', async () => {
    const messages = createRawSnippet(() => ({ render: () => '<p data-testid="extra">Extra</p>' }));
    const { target } = await render({
      messages,
      status: { message: 'Saved.' },
      submitDisabled: true,
      submitDisabledReason: 'No changes to save.',
      onCancel: () => undefined
    });
    const root = byTestId(target, 'actions')!;
    expect(root.getAttribute('role')).toBe('group');
    expect(root.getAttribute('aria-label')).toBe('adminApp.components.formActions.label');
    const extra = byTestId(target, 'extra')!;
    const status = byTestId(target, 'status')!;
    const cancel = byTestId(target, 'cancel')!;
    const save = byTestId(target, 'save')!;
    expect(follows(extra, status)).toBe(true);
    expect(follows(status, cancel)).toBe(true);
    expect([...target.querySelectorAll('p')].some((p) => p.textContent === 'No changes to save.')).toBe(false);
    expect(save.parentElement?.dataset.tip).toBe('No changes to save.');
    expect(document.getElementById(save.getAttribute('aria-describedby') ?? '')?.textContent).toBe(
      'No changes to save.'
    );
    expect(follows(cancel, save)).toBe(true);
    expect(cancel.parentElement).toBe(save.parentElement!.parentElement);
    await expectNoAxeViolations(target);
  });

  it('tells the leave guard while there is something to save, unless a save runs or the page asks itself', async () => {
    const { hasUnsavedWork, keepUnsavedWork } = await import('#lib/admin/unsaved/index.ts');
    const { target, props } = await render({ dirty: false });
    expect(hasUnsavedWork()).toBe(false);
    props.dirty = true;
    expect(hasUnsavedWork()).toBe(true);
    keepUnsavedWork();
    expect(document.activeElement).toBe(target.querySelector('[data-testid="save"]'));
    props.pending = true;
    expect(hasUnsavedWork()).toBe(false);
    props.pending = false;
    props.guardsLeave = false;
    expect(hasUnsavedWork()).toBe(false);
    props.guardsLeave = true;
    expect(hasUnsavedWork()).toBe(true);
    teardown.pop()!();
    expect(hasUnsavedWork()).toBe(false);
  });

  it('after a save that went well shows only the outcome and Close, until something changes', async () => {
    const { target, props } = await render({
      dirty: true,
      onCancel: vi.fn(),
      note: createRawSnippet(() => ({ render: () => '<span>Goes to 3 questions</span>' }))
    });
    expect(target.querySelector('[data-testid="form-actions-note"]')?.textContent).toBe('Goes to 3 questions');
    props.dirty = false;
    props.status = { message: 'Saved' };
    flushSync();
    expect(target.querySelector('[data-testid="status"]')?.textContent).toContain('Saved');
    expect(target.querySelector('[data-testid="save"]')).toBeNull();
    expect(target.querySelector('[data-testid="cancel"]')).toBeNull();
    expect(target.querySelector('[data-testid="form-actions-note"]')).toBeNull();
    const bar = target.querySelector('[data-testid="actions"]') as HTMLElement;
    (target.querySelector('[data-testid="form-actions-close"]') as HTMLElement).click();
    flushSync();
    expect(bar.classList.contains('invisible')).toBe(true);
    props.dirty = true;
    flushSync();
    expect(bar.classList.contains('invisible')).toBe(false);
    expect(target.querySelector('[data-testid="save"]')).not.toBeNull();
    await expectNoAxeViolations(target);
  });

  it('keeps Cancel and Save after a save that failed, and where the caller does not say what is unsaved', async () => {
    const failed = await render({ dirty: false, status: { message: 'Not saved', tone: 'error' } });
    expect(failed.target.querySelector('[data-testid="save"]')).not.toBeNull();
    const always = await render({ keepShown: true, status: { message: 'Saved' } });
    expect(always.target.querySelector('[data-testid="save"]')).not.toBeNull();
    expect(always.target.querySelector('[data-testid="form-actions-close"]')).toBeNull();
  });

  it('renders no Cancel without cancelHref or onCancel', async () => {
    const { target } = await render({});
    expect(byTestId(target, 'cancel')).toBeNull();
  });

  it('renders Cancel as a link with cancelHref and as a button calling onCancel otherwise', async () => {
    const { target: a } = await render({ cancelHref: '/admin/questions' });
    const link = byTestId(a, 'cancel')!;
    expect(link.tagName).toBe('A');
    expect(link.getAttribute('href')).toBe('/admin/questions');
    expect(link.textContent).toContain('common.cancel');

    const onCancel = vi.fn();
    const { target: b } = await render({ onCancel, cancelLabel: 'Discard' });
    const button = byTestId<HTMLButtonElement>(b, 'cancel')!;
    expect(button.tagName).toBe('BUTTON');
    expect(button.type).toBe('button');
    expect(button.textContent).toContain('Discard');
    button.click();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('sizes Cancel and Save to their text, so Cancel sits beside Save rather than above it', async () => {
    const { target } = await render({ onCancel: () => undefined });
    for (const id of ['cancel', 'save']) {
      expect(byTestId(target, id)!.classList.contains('w-full')).toBe(false);
    }
  });

  it('disables Cancel while pending', async () => {
    const { target } = await render({ onCancel: () => undefined, pending: true });
    expect(byTestId<HTMLButtonElement>(target, 'cancel')!.disabled).toBe(true);
  });

  it('renders Save as the main submit button of the form, with its id', async () => {
    const { target } = await render({ form: 'editor', submitId: 'save-id' });
    const save = byTestId<HTMLButtonElement>(target, 'save')!;
    expect(save.type).toBe('submit');
    expect(save.getAttribute('form')).toBe('editor');
    expect(save.id).toBe('save-id');
    expect(save.textContent).toContain('Save');
  });

  it('calls onSubmit from a button-type Save', async () => {
    const onSubmit = vi.fn();
    const { target } = await render({ submitType: 'button', onSubmit });
    const save = byTestId<HTMLButtonElement>(target, 'save')!;
    expect(save.type).toBe('button');
    save.click();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('keeps a disabled Save focusable, described by its own reason, and a press neither submits nor calls onSubmit', async () => {
    const onSubmit = vi.fn();
    const onDisabledPress = vi.fn();
    const { target } = await render({
      submitType: 'button',
      onSubmit,
      onDisabledPress,
      submitDisabled: true,
      submitDisabledReason: 'No changes to save.'
    });
    const save = byTestId<HTMLButtonElement>(target, 'save')!;
    expect(save.disabled).toBe(false);
    expect(save.getAttribute('aria-disabled')).toBe('true');
    const reasonId = save.getAttribute('aria-describedby')!.split(' ')[0];
    expect(document.getElementById(reasonId)?.textContent).toBe('No changes to save.');
    save.click();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onDisabledPress).toHaveBeenCalledTimes(1);
    await expectNoAxeViolations(target);
  });

  it("uses the caller's reason id and renders no reason of its own", async () => {
    const { target } = await render({ submitDisabled: true, submitDisabledReasonId: 'elsewhere' });
    expect(target.querySelector('.tooltip')).toBeNull();
    expect(byTestId(target, 'save')!.getAttribute('aria-describedby')?.split(' ')[0]).toBe('elsewhere');
  });

  it('describes Save by `submitDescribedBy` in every state, after the reason while disabled', async () => {
    const { target, props } = await render({ submitDescribedBy: 'summary' });
    expect(byTestId(target, 'save')!.getAttribute('aria-describedby')).toBe('summary');
    props.submitDisabled = true;
    props.submitDisabledReasonId = 'elsewhere';
    flushSync();
    expect(byTestId(target, 'save')!.getAttribute('aria-describedby')).toBe('elsewhere summary');
  });

  it('renders no reason line while Save is enabled', async () => {
    const { target } = await render({ submitDisabledReason: 'No changes to save.' });
    expect(target.textContent).not.toContain('No changes to save.');
  });

  it('shows the status in a live region, or in none with statusLive false', async () => {
    const { target, props } = await render({});
    const status = byTestId(target, 'status')!;
    expect(status.getAttribute('role')).toBe('status');
    props.status = { message: 'Saved.' };
    flushSync();
    expect(status.textContent).toContain('Saved.');
    expect(status.classList).toContain('text-success');

    const { target: copy } = await render({ status: { message: 'Refused.', tone: 'error' }, statusLive: false });
    expect(byTestId(copy, 'status')!.hasAttribute('role')).toBe(false);
    expect(byTestId(copy, 'status')!.classList).toContain('text-error');
  });

  it('is hidden with nothing to save and nothing to say, and shown otherwise', async () => {
    const { target, props } = await render({ dirty: false });
    const root = byTestId(target, 'actions')!;
    expect(root.classList).toContain('invisible');
    for (const shown of [
      { dirty: true },
      { pending: true },
      { status: { message: 'Saved.' } },
      { errors: [{ fieldId: 'a', message: 'A' }] }
    ]) {
      Object.assign(props, { dirty: false, pending: false, status: undefined, errors: undefined }, shown);
      flushSync();
      expect(root.classList).not.toContain('invisible');
    }
    const { target: always } = await render({ keepShown: true });
    expect(byTestId(always, 'actions')!.classList).not.toContain('invisible');
  });

  it('says what is unsaved over an earlier success, but not over a failure', async () => {
    const { target, props } = await render({ dirty: true, status: { message: 'Saved.' } });
    const status = byTestId(target, 'status')!;
    expect(status.textContent).toContain('adminApp.components.formActions.unsaved');
    props.status = { message: 'Refused.', tone: 'error' };
    flushSync();
    expect(status.textContent).toContain('Refused.');
  });

  it('shows the only error as a link, and several behind a button, and focuses them once per errorsKey', async () => {
    const { target, props } = await render({
      errors: [{ fieldId: 'a', message: 'Error A' }],
      errorsKey: 1,
      errorsTestId: 'errors'
    });
    expect(document.activeElement).toBe(byTestId(target, 'errors'));
    expect(target.querySelector('a[href="#a"]')?.textContent).toBe('Error A');
    props.errors = [
      { fieldId: 'a', message: 'Error A' },
      { fieldId: 'b', message: 'Error B' }
    ];
    props.errorsKey = 2;
    flushSync();
    await tick();
    expect(document.activeElement).toBe(byTestId(target, 'errors'));
    expect(target.querySelector('a[href="#b"]')).toBeNull();
    byTestId(target, 'admin-error-summary-toggle')!.click();
    flushSync();
    expect(target.querySelector('a[href="#b"]')).not.toBeNull();
    await expectNoAxeViolations(target);
  });

  it('sticks to the bottom on an opaque background by default and caps the message area', async () => {
    const messages = createRawSnippet(() => ({ render: () => '<p data-testid="extra">Extra</p>' }));
    const { target } = await render({ messages });
    const root = byTestId(target, 'actions')!;
    for (const cls of ['sticky', 'bottom-0', 'bg-base-100']) expect(root.classList).toContain(cls);
    const area = byTestId(target, 'extra')!.parentElement!;
    for (const cls of ['max-h-[40vh]', 'overflow-y-auto']) expect(area.classList).toContain(cls);
  });

  it('is not sticky with sticky false', async () => {
    const { target } = await render({ sticky: false });
    const root = byTestId(target, 'actions')!;
    expect(root.classList).not.toContain('sticky');
  });
});
