/**
 * `Feedback` and `FeedbackPopup`, mounted for real against a fake app context whose `sendFeedback` each case controls: a send happens once, a failure is shown at once and holds, the form never navigates, the text stays copyable when sending failed, and the popup is named for what it asks.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataApiActionResult } from '#lib/api/base/actionResult.type.ts';

const SUPPORT_EMAIL = 'support@example.org';

const { app } = vi.hoisted(() => ({
  app: {
    sendFeedback: (() => Promise.resolve({ type: 'success' })) as (
      ...args: Array<unknown>
    ) => Promise<DataApiActionResult>
  }
}));

/** Translate a key to itself, with its parameters appended, so a case can see what was passed. */
function translate(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}(${Object.values(params).join(',')})` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t: translate,
    track: () => undefined,
    setFeedbackStatus: () => undefined,
    sendFeedback: (...args: Array<unknown>) => app.sendFeedback(...args),
    appSettings: { admin: { email: SUPPORT_EMAIL } }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: translate, darkMode: false })
}));

const { Feedback } = await import('.');
const { FeedbackPopup } = await import('./popup');

let teardown: Array<() => void> = [];

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  vi.useRealTimers();
});

/** Mount the form and return its target and the callbacks it was given. */
function render(props: Record<string, unknown> = {}) {
  const onCancel = vi.fn();
  const onError = vi.fn();
  const onSent = vi.fn();
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(Feedback, { target, props: { onCancel, onError, onSent, ...props } as never });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return { target, onCancel, onError, onSent };
}

/** Let the pending promise callbacks run and the DOM update. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  await tick();
  flushSync();
}

/** Type a message into the description field. */
function typeMessage(target: HTMLElement, text: string): void {
  const textarea = target.querySelector<HTMLTextAreaElement>('[data-testid="feedback-description"]')!;
  textarea.value = text;
  textarea.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

/** Press the main button. */
function pressSubmit(target: HTMLElement): void {
  target.querySelector<HTMLButtonElement>('[data-testid="feedback-submit"]')!.click();
  flushSync();
}

/** The textarea a `<label>` names with the given text. */
function textareaLabelled(target: HTMLElement, label: string): HTMLTextAreaElement | null {
  const element = [...target.querySelectorAll('label')].find((l) => l.textContent?.trim() === label);
  const id = element?.getAttribute('for');
  return id ? target.querySelector<HTMLTextAreaElement>(`textarea[id="${id}"]`) : null;
}

/** Bring the form into the error state with a writer that rejects. */
async function failSending(target: HTMLElement, text = 'My comment'): Promise<void> {
  app.sendFeedback = () => Promise.reject(new Error('Network down'));
  typeMessage(target, text);
  pressSubmit(target);
  await settle();
}

describe('Feedback', () => {
  it('draws the visible edge of its comment field', () => {
    const { target } = render();
    expect(target.querySelector('[data-testid="feedback-description"]')?.classList).toContain('vaa-control-edge');
  });

  it('after a successful send, the main button closes the form and does not send again', async () => {
    const send = vi.fn(() => Promise.resolve({ type: 'success' } as DataApiActionResult));
    app.sendFeedback = send;
    const { target, onCancel } = render();

    typeMessage(target, 'Nice app');
    pressSubmit(target);
    await settle();
    expect(target.querySelector('[data-testid="feedback-submit"]')!.getAttribute('data-status')).toBe('sent');

    pressSubmit(target);
    await settle();

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('after an error, the main button closes the form and does not send again', async () => {
    const send = vi.fn(() => Promise.resolve({ type: 'failure' } as DataApiActionResult));
    app.sendFeedback = send;
    const { target, onCancel } = render();

    typeMessage(target, 'Nice app');
    pressSubmit(target);
    await settle();
    expect(target.querySelector('[data-testid="feedback-submit"]')!.getAttribute('data-status')).toBe('error');

    pressSubmit(target);
    await settle();

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('sends the kept rating and text again on Try again, and Close after that does not', async () => {
    const send = vi.fn((_data: unknown) => Promise.resolve({ type: 'failure' } as DataApiActionResult));
    app.sendFeedback = send as typeof app.sendFeedback;
    const { target, onCancel } = render();
    target.querySelector<HTMLInputElement>('[data-testid="feedback-rating-4"]')!.click();
    typeMessage(target, 'Nice app');
    pressSubmit(target);
    await settle();

    const retry = target.querySelector<HTMLButtonElement>('[data-testid="feedback-retry"]')!;
    expect(retry.getAttribute('type')).toBe('button');
    retry.click();
    flushSync();
    expect(document.activeElement).toBe(target.querySelector('[data-testid="feedback-status"]'));
    await settle();

    expect(send.mock.calls).toEqual(Array(2).fill([{ description: 'Nice app', rating: 4 }]));
    expect(document.activeElement).toBe(target.querySelector('[role="alert"]'));

    pressSubmit(target);
    await settle();
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('is sent once Try again succeeds', async () => {
    const { target, onSent } = render();
    await failSending(target);
    app.sendFeedback = () => Promise.resolve({ type: 'success' });

    target.querySelector<HTMLButtonElement>('[data-testid="feedback-retry"]')!.click();
    await settle();

    expect(target.querySelector('[data-testid="feedback-submit"]')!.getAttribute('data-status')).toBe('sent');
    expect(onSent).toHaveBeenCalledTimes(1);
  });

  it('shows a rejected send at once in a focused alert and reports it once', async () => {
    const { target, onError } = render();

    await failSending(target);

    const alert = target.querySelector<HTMLElement>('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert!.textContent).toContain('feedback.error.message');
    expect(document.activeElement).toBe(alert);
    expect(onError).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(10_000);
    await settle();
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('keeps the error state when the send succeeds after the timeout', async () => {
    let resolveSend: ((value: DataApiActionResult) => void) | undefined;
    app.sendFeedback = () => new Promise<DataApiActionResult>((resolve) => (resolveSend = resolve));
    const { target, onSent } = render();

    typeMessage(target, 'Slow network');
    pressSubmit(target);
    await settle();
    vi.advanceTimersByTime(5_000);
    await settle();
    resolveSend!({ type: 'success' });
    await settle();

    expect(target.querySelector('[data-testid="feedback-submit"]')!.getAttribute('data-status')).toBe('error');
    expect(onSent).not.toHaveBeenCalled();
  });

  it('prevents the default of a submission, and Cancel is not a submit button', () => {
    const { target } = render();

    const form = target.querySelector<HTMLFormElement>('[data-testid="feedback-form"]')!;
    const event = new Event('submit', { bubbles: true, cancelable: true });
    form.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(target.querySelector('[data-testid="feedback-cancel"]')!.getAttribute('type')).toBe('button');
  });

  it('keeps the text readonly and selectable when sending failed, with the rating first in the email', async () => {
    const { target } = render();
    target.querySelector<HTMLInputElement>('[data-testid="feedback-rating-4"]')!.click();
    flushSync();

    await failSending(target, 'Line one\n  indented');

    const textarea = target.querySelector<HTMLTextAreaElement>('[data-testid="send-fallback-text"]')!;
    expect(textarea.hasAttribute('readonly')).toBe(true);
    expect(textarea.hasAttribute('disabled')).toBe(false);
    expect(textarea.value).toBe('Line one\n  indented');

    const link = target.querySelector<HTMLAnchorElement>('[data-testid="send-fallback-mailto"]')!;
    expect(link.hasAttribute('target')).toBe(false);
    const href = link.getAttribute('href')!;
    expect(href.startsWith(`mailto:${SUPPORT_EMAIL}?`)).toBe(true);
    const body = decodeURIComponent(href.slice(href.indexOf('&body=') + '&body='.length));
    expect(body.startsWith('feedback.rating.valueLabel(4,5)\n\nLine one\n  indented')).toBe(true);
  });

  it('labels the description visibly, caps it at 4,000 characters and counts what is left', () => {
    const { target } = render();

    const textarea = textareaLabelled(target, 'feedback.description.label');
    expect(textarea).not.toBeNull();
    expect(textarea!.getAttribute('maxlength')).toBe('4000');

    typeMessage(target, 'abc');
    const describedBy = textarea!.getAttribute('aria-describedby') ?? '';
    const counter = describedBy
      .split(' ')
      .map((id) => target.querySelector(`[id="${id}"]`))
      .find((element) => element?.textContent?.includes('feedback.description.counter'));
    expect(counter?.textContent).toContain('feedback.description.counter(3997)');
  });

  it('announces sending and sent in a polite status region', async () => {
    let resolveSend: ((value: DataApiActionResult) => void) | undefined;
    app.sendFeedback = () => new Promise<DataApiActionResult>((resolve) => (resolveSend = resolve));
    const { target } = render();

    const status = target.querySelector<HTMLElement>('[data-testid="feedback-status"]')!;
    expect(status.getAttribute('role')).toBe('status');
    typeMessage(target, 'Hello');
    pressSubmit(target);
    await settle();
    expect(status.textContent).toContain('feedback.sending');
    resolveSend!({ type: 'success' });
    await settle();
    expect(status.textContent).toContain('feedback.thanks');
  });

  it('keeps the focus in the form while sending and once sent', async () => {
    const { promise, resolve } = Promise.withResolvers<DataApiActionResult>();
    app.sendFeedback = () => promise;
    const { target } = render();
    const status = target.querySelector<HTMLElement>('[data-testid="feedback-status"]')!;
    typeMessage(target, 'Hello');
    target.querySelector<HTMLButtonElement>('[data-testid="feedback-submit"]')!.focus();

    pressSubmit(target);

    expect(document.activeElement).toBe(status);
    expect(status.textContent).toContain('feedback.sending');

    resolve({ type: 'success' });
    await settle();

    expect(document.activeElement).toBe(status);
    expect(status.textContent).toContain('feedback.thanks');
  });
});

describe('FeedbackPopup', () => {
  /** Mount the popup and return the element it was mounted into. */
  function renderPopup(): HTMLElement {
    const target = document.createElement('div');
    document.body.appendChild(target);
    const component = mount(FeedbackPopup, { target, props: {} as never });
    flushSync();
    teardown.push(() => {
      unmount(component);
      target.remove();
    });
    return target;
  }

  it('is named by the feedback question with the app name', () => {
    const target = renderPopup();

    const dialog = target.querySelector('[data-testid="feedback-popup"]')!;
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.getAttribute('aria-label')).toBe('feedback.popupTitle(dynamic.appName)');
  });

  it('closes after an error without sending again', async () => {
    const send = vi.fn(() => Promise.resolve({ type: 'failure' } as DataApiActionResult));
    app.sendFeedback = send;
    const target = renderPopup();
    const dialog = target.querySelector<HTMLElement>('[data-testid="feedback-popup"]')!;
    const action = [...dialog.querySelectorAll<HTMLButtonElement>('button')].find(
      (button) => !button.hasAttribute('aria-hidden') && button.textContent?.trim() !== ''
    )!;

    typeMessage(target, 'Nice app');
    action.click();
    await settle();
    expect(action.textContent).toContain('common.close');

    action.click();
    await settle();

    expect(send).toHaveBeenCalledTimes(1);
    expect(dialog.hasAttribute('inert')).toBe(true);
  });
});
