/**
 * `SupportForm`, mounted for real against a fake app context and a stubbed support writer: it files with a client token of its own and the closed context it shows, survives every failure with the text intact, works with no settings and no page project, keeps its draft across a remount and swaps it when the page's project changes, and announces a filing in progress.
 */

import { staticSettings, SUPPORT_TICKET_CATEGORIES } from '@openvaa/app-shared';
import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { page } from '$app/state';
import type { FileTicketInput, FileTicketOutcome } from '#lib/api/supportWriter.ts';

const PROJECT = '00000000-0000-4000-8000-0000000000aa';
const OTHER_PROJECT = '00000000-0000-4000-8000-0000000000dd';
const BODY_PROJECT = '00000000-0000-4000-8000-0000000000bb';
const SUPPORT_EMAIL = 'help@example.org';
const ENTITY_ID = '00000000-0000-4000-8000-0000000000cc';
const ELECTION_ID = '00000000-0000-4000-8000-0000000000ee';

const { app, track, writer } = vi.hoisted(() => ({
  app: { withSettings: true },
  track: vi.fn(),
  writer: {
    fileTicket: (async () => ({ type: 'filed', reference: 'ABCD2345' })) as (
      input: FileTicketInput
    ) => Promise<FileTicketOutcome>,
    sources: new Array<{ projectId: string | null }>()
  }
}));

/** The page's data, reactive as the real module's is: a case replaces it whole through `page.data`. */
let pageData = $state.raw<Record<string, unknown>>({});

vi.mock('$app/state', () => ({
  page: {
    get data() {
      return pageData;
    },
    set data(value: Record<string, unknown>) {
      pageData = value;
    },
    route: { id: null },
    url: new URL('http://localhost/')
  }
}));

/** Translate a key to itself, with its parameters appended, so a case can see what was passed. */
function translate(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}(${Object.values(params).join(',')})` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t: translate,
    track,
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
  track.mockClear();
  page.data = { projectId: PROJECT };
  page.route.id = null;
  page.url = new URL('http://localhost/') as typeof page.url;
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

/** Choose a category. */
function choose(target: HTMLElement, category: string): void {
  const select = byTestId<HTMLSelectElement>(target, 'support-category');
  select.value = category;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  flushSync();
}

/** Choose a category and type a message. */
function fill(target: HTMLElement, message = 'The results page is empty.'): void {
  choose(target, 'results');
  type(byTestId<HTMLTextAreaElement>(target, 'support-message'), message);
}

/** Set the address of the signed-in user on the page. */
function signIn(email: string): void {
  page.data = { projectId: PROJECT, user: { email, passwordSet: true } as NonNullable<typeof page.data.user> };
}

/** Stub the writer with these answers in turn, the last one repeated, and return the inputs it is given. */
function answerFilings(...outcomes: Array<FileTicketOutcome>): Array<FileTicketInput> {
  const inputs = new Array<FileTicketInput>();
  writer.fileTicket = async (input) => {
    inputs.push(input);
    return outcomes[Math.min(inputs.length, outcomes.length) - 1];
  };
  return inputs;
}

/** Press Send. */
async function send(target: HTMLElement): Promise<void> {
  byTestId<HTMLButtonElement>(target, 'support-submit').click();
  await settle();
}

/** Press Try again. */
async function retry(target: HTMLElement): Promise<void> {
  byTestId<HTMLButtonElement>(target, 'support-retry').click();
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
  it('files an anonymous request once with the context, the trap and the fill time', async () => {
    const fileTicket = vi.fn(
      async (_input: FileTicketInput) => ({ type: 'filed', reference: 'ABCD2345' }) as FileTicketOutcome
    );
    writer.fileTicket = fileTicket;
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const { target } = render();
    fill(target);
    now.mockReturnValue(1_004_500);

    await send(target);

    expect(fileTicket).toHaveBeenCalledTimes(1);
    const input = fileTicket.mock.calls[0][0] as unknown as FileTicketInput;
    expect(input).toMatchObject({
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
    expect(track).not.toHaveBeenCalled();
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

  it('keeps what the address carries out of the request and of the fallback email', async () => {
    const inputs = answerFilings({ type: 'failure' });
    page.url = new URL(
      `http://localhost/results?electionId=${ELECTION_ID}&token_hash=hash-secret&code=code-secret&state=state-secret#fragment-secret`
    ) as typeof page.url;
    const { target } = render();
    fill(target);

    await send(target);

    expect(inputs[0].context.election_ids).toEqual([ELECTION_ID]);
    const sent = JSON.stringify(inputs[0].context);
    const email = decodeURIComponent(byTestId<HTMLAnchorElement>(target, 'send-fallback-mailto').getAttribute('href')!);
    for (const text of [sent, email]) expect(text).not.toMatch(/secret|token_hash/);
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

  it.each([
    ['throttled', 'throttled'],
    ['archived', 'archived'],
    ['timeout', 'timeout'],
    ['failure', 'failure'],
    ['invalid', 'failure']
  ] as const)('reports a filing answered %s as a support_error with the reason %s alone', async (outcome, reason) => {
    answerFilings({ type: outcome } as FileTicketOutcome);
    const { target } = render();
    fill(target);

    await send(target);

    expect(track.mock.calls).toEqual([['support_error', { reason }]]);
  });

  it('files an edited retry with a new token, and an unchanged one with the same', async () => {
    const inputs = answerFilings({ type: 'timeout' });
    const { target } = render();
    fill(target);
    await send(target);
    await retry(target);
    type(byTestId<HTMLTextAreaElement>(target, 'support-message'), 'The results page is empty on my phone.');
    await retry(target);
    type(byTestId<HTMLInputElement>(target, 'support-reply-email'), 'me@example.org');
    await retry(target);
    choose(target, 'profile');
    await retry(target);
    await retry(target);

    const tokens = inputs.map((input) => input.clientToken);
    expect(tokens[1]).toBe(tokens[0]);
    expect(tokens[5]).toBe(tokens[4]);
    expect(new Set(tokens).size).toBe(4);
  });

  it('keeps the token of an unchanged request over a remount and gives an edited one a new token', async () => {
    signIn('a@example.org');
    const inputs = answerFilings({ type: 'timeout' });
    const first = render();
    fill(first.target);
    await send(first.target);
    first.destroy();

    const second = render();
    await send(second.target);
    second.destroy();

    const third = render();
    type(byTestId<HTMLTextAreaElement>(third.target, 'support-message'), 'Another text');
    await send(third.target);

    expect(inputs.map((input) => input.replyEmail)).toEqual(Array(3).fill('a@example.org'));
    expect(inputs[1].clientToken).toBe(inputs[0].clientToken);
    expect(inputs[2].clientToken).not.toBe(inputs[0].clientToken);
  });

  it('gives two copies of an unsent draft different tokens', async () => {
    const inputs = answerFilings({ type: 'filed', reference: 'ABCD2345' });
    const copy = JSON.stringify({ message: 'Half written', clientToken: crypto.randomUUID(), startedAt: 0 });
    sessionStorage.setItem(`openvaa:support-draft:${PROJECT}`, copy);
    const first = render();
    await send(first.target);
    first.destroy();

    sessionStorage.setItem(`openvaa:support-draft:${PROJECT}`, copy);
    const second = render();
    type(byTestId<HTMLTextAreaElement>(second.target, 'support-message'), 'Half written, then finished');
    await send(second.target);

    expect(inputs.map((input) => input.message)).toEqual(['Half written', 'Half written, then finished']);
    expect(inputs[1].clientToken).not.toBe(inputs[0].clientToken);
  });

  it('announces a retry in progress, keeps the focus in the form and the fields read-only until the answer', async () => {
    answerFilings({ type: 'failure' });
    const { target } = render();
    fill(target);
    await send(target);
    const { promise, resolve } = Promise.withResolvers<FileTicketOutcome>();
    writer.fileTicket = () => promise;
    const button = byTestId<HTMLButtonElement>(target, 'support-retry');
    button.focus();

    await retry(target);

    const status = byTestId(target, 'support-status');
    expect(status.getAttribute('role')).toBe('status');
    expect(status.textContent?.trim()).toBe('support.sending');
    expect(document.activeElement).toBe(status);
    expect(byTestId(target, 'support-submit')).toBe(button);
    expect(byTestId<HTMLTextAreaElement>(target, 'support-message').readOnly).toBe(true);
    expect(byTestId<HTMLInputElement>(target, 'support-reply-email').readOnly).toBe(true);
    await expectNoAxeViolations(target);

    resolve({ type: 'failure' });
    await settle();

    expect(status.textContent?.trim()).toBe('');
    expect(document.activeElement).toBe(target.querySelector('[role="alert"]'));
    expect(byTestId<HTMLTextAreaElement>(target, 'support-message').readOnly).toBe(false);
    expect(byTestId<HTMLInputElement>(target, 'support-reply-email').readOnly).toBe(false);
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

  it('cannot file when the page says it has no project, whatever the body names', async () => {
    page.data = { projectId: null };
    document.body.dataset.projectId = BODY_PROJECT;
    const inputs = answerFilings({ type: 'filed', reference: 'ABCD2345' });
    const { target } = render();
    fill(target);

    expect(byTestId(target, 'support-error').textContent).toContain('support.error.noProject');
    byTestId(target, 'support-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await settle();

    expect(inputs).toEqual([]);
  });

  it("swaps the draft when the page's project changes under the mounted form", async () => {
    const inputs = answerFilings({ type: 'filed', reference: 'ABCD2345' });
    const { target } = render();
    fill(target, 'For the first project');
    const token = storedDraft()!.clientToken;

    page.data = { projectId: OTHER_PROJECT };
    flushSync();

    expect(byTestId<HTMLTextAreaElement>(target, 'support-message').value).toBe('');
    expect(storedDraft()).toMatchObject({ message: 'For the first project', clientToken: token });

    fill(target, 'For the second project');
    await send(target);

    expect(writer.sources.at(-1)!.projectId).toBe(OTHER_PROJECT);
    expect(inputs).toHaveLength(1);
    expect(inputs[0].message).toBe('For the second project');
    expect(inputs[0].clientToken).not.toBe(token);
    expect(storedDraft()).toMatchObject({ message: 'For the first project', clientToken: token });
    expect(storedDraft(OTHER_PROJECT)).toBeNull();
  });

  it('prefills the address of whoever is signed in, not the one a closed form was prefilled with', () => {
    signIn('a@example.org');
    const first = render();
    fill(first.target, 'Half written');
    expect(storedDraft()!.replyEmail).toBeUndefined();
    first.destroy();

    signIn('b@example.org');
    const second = render();

    expect(byTestId<HTMLInputElement>(second.target, 'support-reply-email').value).toBe('b@example.org');
    expect(byTestId<HTMLTextAreaElement>(second.target, 'support-message').value).toBe('Half written');
  });

  it('keeps a reply address the user typed over a remount', () => {
    signIn('a@example.org');
    const first = render();
    type(byTestId<HTMLInputElement>(first.target, 'support-reply-email'), 'typed@example.org');
    first.destroy();

    const second = render();

    expect(byTestId<HTMLInputElement>(second.target, 'support-reply-email').value).toBe('typed@example.org');
  });

  it('keeps a removed reply address removed over a remount', async () => {
    signIn('a@example.org');
    const inputs = answerFilings({ type: 'timeout' });
    const first = render();
    fill(first.target);
    type(byTestId<HTMLInputElement>(first.target, 'support-reply-email'), '');
    await send(first.target);
    first.destroy();

    const second = render();
    expect(byTestId<HTMLInputElement>(second.target, 'support-reply-email').value).toBe('');
    await send(second.target);

    expect(inputs.map((input) => input.replyEmail)).toEqual([undefined, undefined]);
    expect(inputs[1].clientToken).toBe(inputs[0].clientToken);
  });

  it('keeps what was typed before its script ran', () => {
    signIn('a@example.org');
    const target = document.createElement('div');
    document.body.appendChild(target);
    const component = mount(SupportForm, { target, props: {} });
    teardown.push(() => {
      unmount(component);
      target.remove();
    });
    const message = byTestId<HTMLTextAreaElement>(target, 'support-message');
    const reply = byTestId<HTMLInputElement>(target, 'support-reply-email');
    for (const [field, text] of [
      [message, 'Typed early'],
      [reply, 'early@example.org']
    ] as const) {
      field.value = text;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }

    flushSync();

    expect(message.value).toBe('Typed early');
    expect(reply.value).toBe('early@example.org');
    expect(storedDraft()).toMatchObject({
      message: 'Typed early',
      replyEmail: 'early@example.org',
      startedAt: Math.round(performance.timeOrigin)
    });
  });

  it('counts the fill time of a restored message from the first opening', async () => {
    const inputs = answerFilings({ type: 'failure' });
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const first = render();
    fill(first.target);
    first.destroy();

    now.mockReturnValue(1_060_000);
    const second = render();
    now.mockReturnValue(1_060_500);
    await send(second.target);

    expect(inputs[0].fillMs).toBe(60_500);
  });

  it('counts the fill time of a form reopened blank from its own opening', async () => {
    const inputs = answerFilings({ type: 'failure' });
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    render().destroy();

    now.mockReturnValue(1_060_000);
    const second = render();
    fill(second.target);
    now.mockReturnValue(1_060_500);
    await send(second.target);

    expect(inputs[0].fillMs).toBe(500);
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

  it('draws the visible edge of its category and message fields', () => {
    const { target } = render();
    for (const testId of ['support-category', 'support-message'])
      expect(byTestId(target, testId).classList).toContain('vaa-control-edge');
  });

  it('offers the categories in a select named by its visible label, with none chosen, and keeps the choice over a remount', () => {
    const first = render();
    const select = byTestId<HTMLSelectElement>(first.target, 'support-category');
    expect(first.target.querySelector(`label[for="${select.id}"]`)?.textContent).toBe('support.category.legend');
    expect([...select.options].filter((o) => !o.disabled).map((o) => o.value)).toEqual([...SUPPORT_TICKET_CATEGORIES]);
    expect(select.value).toBe('');
    choose(first.target, 'profile');
    first.destroy();

    const second = render();
    expect(byTestId<HTMLSelectElement>(second.target, 'support-category').value).toBe('profile');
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
