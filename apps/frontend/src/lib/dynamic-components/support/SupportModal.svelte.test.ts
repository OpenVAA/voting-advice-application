/**
 * `SupportModal`, mounted for real against a fake app context holding a real `openSupportModal` handle: the modal registers its opener while mounted, opens the support form with what the opener passed, and a closed form keeps its draft.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { polyfillDialogs } from '#lib/components/modal/dialogPlatform.testUtils.ts';
import { page } from '$app/state';
import type { FileTicketInput, FileTicketOutcome } from '#lib/api/supportWriter.ts';
import type { SupportOpenInput } from '#lib/support/supportOpenInput.ts';

const PROJECT = '00000000-0000-4000-8000-0000000000aa';
const ENTITY_ID = '00000000-0000-4000-8000-0000000000cc';

const { handle, writer } = vi.hoisted(() => {
  let value: ((input?: unknown) => void) | undefined;
  return {
    handle: {
      get current() {
        return value;
      },
      set(v: ((input?: unknown) => void) | undefined) {
        value = v;
      }
    },
    writer: {
      fileTicket: (async () => ({ type: 'filed', reference: 'ABCD2345' })) as (
        input: FileTicketInput
      ) => Promise<FileTicketOutcome>
    }
  };
});

/** Translate a key to itself, with its parameters appended. */
function translate(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}(${Object.values(params).join(',')})` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t: translate,
    locale: 'en',
    appType: { current: 'contestant' },
    appSettings: { admin: { email: 'help@example.org' } },
    openSupportModal: handle
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: translate, darkMode: false })
}));

vi.mock('#lib/api/supportWriter.ts', () => ({
  createSupportWriter: () => ({ fileTicket: (input: FileTicketInput) => writer.fileTicket(input) })
}));

const { SupportModal } = await import('.');

let restoreDialogs: () => void;
let teardown: Array<() => void> = [];

beforeAll(() => {
  restoreDialogs = polyfillDialogs();
  return () => restoreDialogs();
});

beforeEach(() => {
  page.data = { projectId: PROJECT };
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  sessionStorage.clear();
  page.data = {};
});

/** Mount the modal and return its target and its unmount function. */
function render() {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(SupportModal, { target, props: {} });
  flushSync();
  let mounted = true;
  function destroy(): void {
    if (!mounted) return;
    mounted = false;
    unmount(component);
    target.remove();
  }
  teardown.push(destroy);
  return { target, destroy };
}

/** Open the dialog through the app context's handle. */
async function open(input?: SupportOpenInput): Promise<void> {
  handle.current?.(input);
  await tick();
  flushSync();
}

/** Let the pending promise callbacks run and the DOM update. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  await tick();
  flushSync();
}

describe('SupportModal', () => {
  it('registers the opener while mounted and withdraws it when unmounted', () => {
    const { destroy } = render();

    expect(typeof handle.current).toBe('function');
    destroy();
    expect(handle.current).toBeUndefined();
  });

  it('opens a dialog titled for support holding the form with what the opener passed', async () => {
    const fileTicket = vi.fn(
      async (_input: FileTicketInput) => ({ type: 'filed', reference: 'ABCD2345' }) as FileTicketOutcome
    );
    writer.fileTicket = fileTicket;
    const { target } = render();

    await open({
      failure: 'read-failure',
      errorStatus: 500,
      entity: { type: 'candidate', id: ENTITY_ID },
      replyEmail: 'cand@example.org'
    });

    const dialog = target.querySelector('dialog')!;
    expect(dialog.hasAttribute('open')).toBe(true);
    expect(dialog.textContent).toContain('support.title');
    const form = dialog.querySelector('[data-testid="support-form"]')!;
    expect(form).not.toBeNull();
    expect(dialog.querySelector<HTMLInputElement>('[data-testid="support-reply-email"]')!.value).toBe(
      'cand@example.org'
    );

    const message = dialog.querySelector<HTMLTextAreaElement>('[data-testid="support-message"]')!;
    message.value = 'Help';
    message.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    dialog.querySelector<HTMLButtonElement>('[data-testid="support-submit"]')!.click();
    await settle();

    const input = fileTicket.mock.calls[0][0];
    expect(input.entity).toEqual({ type: 'candidate', id: ENTITY_ID });
    expect(input.context).toMatchObject({ failure: 'read-failure', error_status: 500, app: 'contestant' });
  });

  it('keeps the draft when the dialog is closed, so the next opening restores the message', async () => {
    const { target } = render();
    await open();
    const message = target.querySelector<HTMLTextAreaElement>('[data-testid="support-message"]')!;
    message.value = 'Half written';
    message.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    const close = [...target.querySelectorAll<HTMLButtonElement>('[data-testid="support-form"] button')].find(
      (button) => button.textContent?.trim() === 'support.close'
    )!;
    close.click();
    await settle();
    expect(target.querySelector('dialog')!.hasAttribute('open')).toBe(false);

    await open();

    expect(target.querySelector<HTMLTextAreaElement>('[data-testid="support-message"]')!.value).toBe('Half written');
  });
});
