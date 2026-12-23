/**
 * `SupportForm`, mounted for real against a fake app context and a stubbed support writer: it files with the draft's token and the closed context it shows, survives every failure with the text intact, works with no settings and no page project, and keeps its draft across a remount.
 */

import { staticSettings } from '@openvaa/app-shared';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { page } from '$app/state';
import type { FileTicketInput, FileTicketOutcome } from '#lib/api/supportWriter.ts';

const PROJECT = '00000000-0000-4000-8000-0000000000aa';
const BODY_PROJECT = '00000000-0000-4000-8000-0000000000bb';
const SUPPORT_EMAIL = 'help@example.org';
const ENTITY_ID = '00000000-0000-4000-8000-0000000000cc';

const { app, writer } = vi.hoisted(() => ({
  app: { withSettings: true },
  writer: {
    fileTicket: (async () => ({ type: 'filed', reference: 'ABCD2345' })) as (
      input: FileTicketInput
    ) => Promise<FileTicketOutcome>,
    sources: new Array<{ projectId: string | null }>()
  }
}));

/** Translate a key to itself, with its parameters appended, so a case can see what was passed. */
function translate(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}(${Object.values(params).join(',')})` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t: translate,
    locale: 'en',
    appType: { current: 'voter' },
    ...(app.withSettings ? { appSettings: { admin: { email: SUPPORT_EMAIL } } } : {})
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: translate, darkMode: false })
}));

vi.mock('#lib/api/supportWriter.ts', () => ({
  createSupportWriter: (source: { projectId: string | null }) => {
    writer.sources.push(source);
    return { fileTicket: (input: FileTicketInput) => writer.fileTicket(input) };
  }
}));

const { SupportForm } = await import('.');

let teardown: Array<() => void> = [];

beforeEach(() => {
  app.withSettings = true;
  writer.sources = [];
  page.data = { projectId: PROJECT };
  page.route.id = null;
  delete document.body.dataset.projectId;
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  sessionStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  page.data = {};
});

/** Mount the form and return its target and the unmount function. */
function render(props: Record<string, unknown> = {}) {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(SupportForm, { target, props: props as never });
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

/** Let the pending promise callbacks run and the DOM update. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  await tick();
  flushSync();
}

/** One element by its test id. */
function byTestId<TElement extends HTMLElement = HTMLElement>(target: HTMLElement, id: string): TElement {
  const element = target.querySelector<TElement>(`[data-testid="${id}"]`);
  if (!element) throw new Error(`No element with the test id ${id}`);
  return element;
}

/** Type into a field. */
function type(field: HTMLInputElement | HTMLTextAreaElement, text: string): void {
  field.value = text;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
}

/** Choose a category and type a message. */
function fill(target: HTMLElement, message = 'The results page is empty.'): void {
  byTestId<HTMLInputElement>(target, 'support-category-results').click();
  flushSync();
  type(byTestId<HTMLTextAreaElement>(target, 'support-message'), message);
}

/** Press Send. */
async function send(target: HTMLElement): Promise<void> {
  byTestId<HTMLButtonElement>(target, 'support-submit').click();
  await settle();
}

/** The stored draft of the project. */
function storedDraft(projectId = PROJECT): Record<string, unknown> | null {
  const text = sessionStorage.getItem(`openvaa:support-draft:${projectId}`);
  return text ? JSON.parse(text) : null;
}

/** The decoded body of a mailto href. */
function mailBody(href: string): string {
  return decodeURIComponent(href.slice(href.indexOf('&body=') + '&body='.length));
}

describe('SupportForm', () => {
  it('files an anonymous request once with the draft token, the context, the trap and the fill time', async () => {
    const fileTicket = vi.fn(
      async (_input: FileTicketInput) => ({ type: 'filed', reference: 'ABCD2345' }) as FileTicketOutcome
    );
    writer.fileTicket = fileTicket;
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const { target } = render();
    fill(target);
    const token = storedDraft()!.clientToken;
    now.mockReturnValue(1_004_500);

    await send(target);

    expect(fileTicket).toHaveBeenCalledTimes(1);
    const input = fileTicket.mock.calls[0][0] as unknown as FileTicketInput;
    expect(input).toMatchObject({
      clientToken: token,
      category: 'results',
      message: 'The results page is empty.',
      trap: '',
      fillMs: 4500,
      timeoutMs: 8000
    });
    expect(input.context).toMatchObject({ app: 'voter', locale: 'en', build: 'test' });
    expect(input.entity).toBeUndefined();
    expect(writer.sources.at(-1)!.projectId).toBe(PROJECT);
    const reference = byTestId(target, 'support-reference');
    expect(reference.getAttribute('role')).toBe('status');
    expect(reference.textContent).toContain('ABCD2345');
    expect(document.activeElement).toBe(reference);
    expect(storedDraft()).toBeNull();
  });

  it('prefills the reply field with the signed-in user address, editable, and sends the entity it is given', async () => {
    const fileTicket = vi.fn(
      async (_input: FileTicketInput) => ({ type: 'filed', reference: 'ABCD2345' }) as FileTicketOutcome
    );
    writer.fileTicket = fileTicket;
    page.data = {
      projectId: PROJECT,
      session: { userId: 'u1', expiresAt: null },
      user: { email: 'cand@example.org', passwordSet: true } as NonNullable<typeof page.data.user>
    };
    const { target } = render({ entity: { type: 'candidate', id: ENTITY_ID } });

    const reply = byTestId<HTMLInputElement>(target, 'support-reply-email');
    expect(reply.value).toBe('cand@example.org');
    expect(reply.readOnly).toBe(false);
    expect(reply.type).toBe('email');
    expect(reply.getAttribute('autocomplete')).toBe('email');
    type(reply, 'other@example.org');
    fill(target);
    await send(target);

    const input = fileTicket.mock.calls[0][0] as unknown as FileTicketInput;
    expect(input.entity).toEqual({ type: 'candidate', id: ENTITY_ID });
    expect(input.replyEmail).toBe('other@example.org');
    expect(input.context).toMatchObject({ signed_in: true, has_password: true });
  });

  it('lists in its details exactly the context it sends', async () => {
    const fileTicket = vi.fn(
      async (_input: FileTicketInput) => ({ type: 'filed', reference: 'ABCD2345' }) as FileTicketOutcome
    );
    writer.fileTicket = fileTicket;
    const { target } = render({ errorStatus: 500, failure: 'read-failure' });
    const details = byTestId(target, 'support-details');
    const listed = [...details.querySelectorAll<HTMLElement>('[data-context-key]')].map(
      (element) => element.dataset.contextKey
    );

    fill(target);
    await send(target);

    const sent = (fileTicket.mock.calls[0][0] as unknown as FileTicketInput).context;
    expect(listed.sort()).toEqual(Object.keys(sent).sort());
    expect(sent).toMatchObject({ error_status: 500, failure: 'read-failure' });
  });

  it.each([
    ['throttled', 'support.error.throttled'],
    ['archived', 'support.error.archived'],
    ['failure', 'support.error.failure'],
    ['invalid', 'support.error.failure'],
    ['timeout', 'support.error.timeout']
  ] as const)('keeps the text and offers Retry, Copy and email when filing answers %s', async (outcome, sentence) => {
    const fileTicket = vi.fn(async (_input: FileTicketInput) => ({ type: outcome }) as FileTicketOutcome);
    writer.fileTicket = fileTicket;
    const { target } = render();
    fill(target, 'Line one\n  indented');

    await send(target);

    const alert = byTestId(target, 'support-error').querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain(sentence);
    const message = byTestId<HTMLTextAreaElement>(target, 'support-message');
    expect(message.readOnly).toBe(false);
    expect(message.disabled).toBe(false);
    expect(message.value).toBe('Line one\n  indented');
    const href = byTestId<HTMLAnchorElement>(target, 'send-fallback-mailto').getAttribute('href')!;
    expect(href.startsWith(`mailto:${SUPPORT_EMAIL}?`)).toBe(true);
    expect(mailBody(href).startsWith('Line one\n  indented')).toBe(true);

    byTestId<HTMLButtonElement>(target, 'support-retry').click();
    await settle();

    expect(fileTicket).toHaveBeenCalledTimes(2);
    const [first, second] = fileTicket.mock.calls.map((call) => (call as unknown as [FileTicketInput])[0]);
    expect(second.clientToken).toBe(first.clientToken);
  });

  it('works with no settings, writing to the static contact and filing for the project on the body', async () => {
    app.withSettings = false;
    page.data = {};
    document.body.dataset.projectId = BODY_PROJECT;
    writer.fileTicket = async () => ({ type: 'failure' });
    const { target } = render();
    fill(target);

    await send(target);

    expect(writer.sources.at(-1)!.projectId).toBe(BODY_PROJECT);
    const href = byTestId<HTMLAnchorElement>(target, 'send-fallback-mailto').getAttribute('href')!;
    expect(href.startsWith(`mailto:${staticSettings.admin.email}?`)).toBe(true);
  });

  it('explains that it cannot file without a project and offers the fallback at once', () => {
    page.data = {};
    document.body.dataset.projectId = 'not-a-uuid';
    const { target } = render();
    fill(target);

    const submit = byTestId<HTMLButtonElement>(target, 'support-submit');
    expect(submit.getAttribute('aria-disabled') === 'true' || submit.disabled).toBe(true);
    expect(byTestId(target, 'support-error').textContent).toContain('support.error.noProject');
    expect(target.querySelector('[data-testid="send-fallback-mailto"]')).not.toBeNull();
  });

  it('restores the message and the token from the draft after a remount', () => {
    const first = render();
    fill(first.target, 'Half written');
    const token = storedDraft()!.clientToken;
    first.destroy();

    const second = render();

    expect(byTestId<HTMLTextAreaElement>(second.target, 'support-message').value).toBe('Half written');
    expect(storedDraft()!.clientToken).toBe(token);
  });

  it('keeps its honeypot out of the tab order and out of the accessibility tree, and sends what fills it', async () => {
    const fileTicket = vi.fn(
      async (_input: FileTicketInput) => ({ type: 'filed', reference: 'ABCD2345' }) as FileTicketOutcome
    );
    writer.fileTicket = fileTicket;
    const { target } = render();
    const trap = target.querySelector<HTMLInputElement>('input[name="website"]')!;

    expect(trap.tabIndex).toBe(-1);
    expect(trap.getAttribute('autocomplete')).toBe('off');
    expect(trap.closest('[aria-hidden="true"]')).not.toBeNull();
    type(trap, 'https://spam.example');
    fill(target);
    await send(target);

    expect((fileTicket.mock.calls[0][0] as unknown as FileTicketInput).trap).toBe('https://spam.example');
  });

  it('labels the message, caps it and counts, keeps Send unavailable while it is blank and never navigates', () => {
    const { target } = render();
    const message = byTestId<HTMLTextAreaElement>(target, 'support-message');
    const label = target.querySelector(`label[for="${message.id}"]`);

    expect(label?.textContent).toContain('support.message.label');
    expect(message.getAttribute('maxlength')).toBe('4000');
    const submit = byTestId<HTMLButtonElement>(target, 'support-submit');
    expect(submit.getAttribute('aria-disabled') === 'true' || submit.disabled).toBe(true);
    type(message, 'abc');
    expect(target.textContent).toContain('support.message.counter(3997)');
    expect(submit.getAttribute('aria-disabled') === 'true' || submit.disabled).toBe(false);

    const event = new Event('submit', { bubbles: true, cancelable: true });
    byTestId(target, 'support-form').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('draws the visible edge of its message and reply fields', () => {
    const { target } = render();
    for (const testId of ['support-message', 'support-reply-email']) {
      expect(target.querySelector(`[data-testid="${testId}"]`)?.classList).toContain('vaa-control-edge');
    }
  });

  it('has no axe violation by default, when sent and in error', async () => {
    writer.fileTicket = async () => ({ type: 'failure' });
    const errored = render();
    await expectNoAxeViolations(errored.target);
    fill(errored.target);
    await send(errored.target);
    await expectNoAxeViolations(errored.target);
    errored.destroy();
    sessionStorage.clear();

    writer.fileTicket = async () => ({ type: 'filed', reference: 'ABCD2345' });
    const sent = render();
    fill(sent.target);
    await send(sent.target);
    await expectNoAxeViolations(sent.target);
  });
});
