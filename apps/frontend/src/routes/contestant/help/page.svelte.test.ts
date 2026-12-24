/**
 * The Help page, mounted for real against a fake contestant context, with the real support form inline in its support section and a stubbed support writer.
 *
 * The fake context is the shared `fakeContestantContext`. The support form reads the app context, which the mock answers with the contestant app; the entity the form files with comes from the page's query, checked for its shape alone.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeContestantContext } from '#lib/contexts/contestant/contestantContext.testUtils.svelte.ts';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { page } from '$app/state';
import type { BasicUserData } from '#lib/api/base/dataWriter.type.ts';
import type { FileTicketInput, FileTicketOutcome } from '#lib/api/supportWriter.ts';

const PROJECT = '00000000-0000-4000-8000-0000000000aa';
const ENTITY_ID = '00000000-0000-4000-8000-0000000000cc';
const USER_EMAIL = 'candidate@example.org';

const { writer } = vi.hoisted(() => ({
  writer: {
    fileTicket: (async () => ({ type: 'filed', reference: 'ABCD2345' })) as (
      input: FileTicketInput
    ) => Promise<FileTicketOutcome>
  }
}));

vi.mock('#lib/api/supportWriter.ts', () => ({
  createSupportWriter: () => ({ fileTicket: (input: FileTicketInput) => writer.fileTicket(input) })
}));

const { context, box } = fakeContestantContext(
  { user: undefined as BasicUserData | undefined, isAuthenticated: false as boolean },
  () => ({
    appCustomization: { current: {} },
    appSettings: { admin: { email: 'support@example.org' }, contestantApp: { servedEntityTypes: {} } }
  })
);

vi.mock('#lib/contexts/contestant/index.ts', () => ({ getContestantContext: () => context }));

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t: (key: string) => key,
    locale: 'en',
    appType: { current: 'contestant' },
    appSettings: { admin: { email: 'support@example.org' } }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false },
    setRouteTitle: () => undefined,
    pageStyles: { use: () => undefined },
    topBarSettings: { use: () => undefined }
  })
}));

// jsdom ships no `window.matchMedia`, and `svelte/motion` reads it when it is imported. The page reaches it through the `#layouts/main` barrel, so without this the file fails at import. The stub answers "no preference".
if (typeof window.matchMedia !== 'function') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false
    })
  });
}

const HelpPage = (await import('./+page.svelte')).default;

let teardown: Array<() => void> = [];

/** Set the address the stubbed `page` answers with. */
function setAddress(address: string): void {
  (page as unknown as { url: URL }).url = new URL(address);
}

beforeEach(() => {
  page.data = { projectId: PROJECT };
  setAddress('http://localhost/contestant/help');
});

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  page.data = {};
  setAddress('http://localhost/');
  box.set({ user: undefined, isAuthenticated: false });
  sessionStorage.clear();
  vi.restoreAllMocks();
});

function render(): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(HelpPage, { target, props: {} as never });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

/** Let the pending promise callbacks run and the DOM update. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  flushSync();
}

/** One element by its test id. */
function byTestId<TElement extends HTMLElement = HTMLElement>(target: HTMLElement, id: string): TElement {
  const element = target.querySelector<TElement>(`[data-testid="${id}"]`);
  if (!element) throw new Error(`No element with the test id ${id}`);
  return element;
}

/** Type a message and press Send, answering with the input the writer was given. */
async function file(target: HTMLElement): Promise<FileTicketInput> {
  const fileTicket = vi.fn(
    async (_input: FileTicketInput) => ({ type: 'filed', reference: 'ABCD2345' }) as FileTicketOutcome
  );
  writer.fileTicket = fileTicket;
  const message = byTestId<HTMLTextAreaElement>(target, 'support-message');
  message.value = 'My profile is not shown.';
  message.dispatchEvent(new Event('input', { bubbles: true }));
  flushSync();
  byTestId<HTMLButtonElement>(target, 'support-submit').click();
  await settle();
  expect(fileTicket).toHaveBeenCalledOnce();
  return fileTicket.mock.calls[0][0];
}

describe('the Help page’s support section', () => {
  it('holds the support form inline, under the support anchor, with a heading and no support button', () => {
    const target = render();

    const section = target.querySelector<HTMLElement>('#support');
    expect(section).not.toBeNull();
    const form = section!.querySelector('[data-testid="support-form"]');
    expect(form).not.toBeNull();
    expect(section!.querySelector('h2')?.textContent?.trim()).toBe('support.title');
    // Inline: no dialog, no Close button.
    expect(target.querySelector('dialog')).toBeNull();
    expect(form!.textContent).not.toContain('support.close');
    expect(target.querySelector('[data-testid="contestant-contact-support"]')).toBeNull();
    expect(target.querySelector('[href^="mailto:"]')).toBeNull();
  });

  it('passes the axe scan with the form inline', async () => {
    const target = render();

    await expectNoAxeViolations(target.querySelector('#support')!);
  });

  it('files with the entity the query names', async () => {
    setAddress(`http://localhost/contestant/help?entityType=candidate&entityId=${ENTITY_ID}`);
    const target = render();

    const input = await file(target);
    expect(input.entity).toEqual({ type: 'candidate', id: ENTITY_ID });
  });

  it.each([
    ['an id that is not a uuid', '?entityType=candidate&entityId=not-a-uuid'],
    ['an entity type the app does not serve', `?entityType=robot&entityId=${ENTITY_ID}`],
    ['a type with no id', '?entityType=candidate'],
    ['no query', '']
  ])('files with no entity for %s', async (_, query) => {
    setAddress(`http://localhost/contestant/help${query}`);
    const target = render();

    const input = await file(target);
    expect(input.entity).toBeUndefined();
  });

  it('prefills the reply field with the signed-in user’s address', () => {
    box.set({
      user: { id: 'user-1', email: USER_EMAIL, username: USER_EMAIL } as BasicUserData,
      isAuthenticated: true
    });
    const target = render();

    expect(byTestId<HTMLInputElement>(target, 'support-reply-email').value).toBe(USER_EMAIL);
  });

  it('prefills the reply field with the address the page’s load read, where the context holds no user', () => {
    page.data = { projectId: PROJECT, replyEmail: USER_EMAIL };
    const target = render();

    expect(byTestId<HTMLInputElement>(target, 'support-reply-email').value).toBe(USER_EMAIL);
  });

  it('leaves the reply field empty for a visitor who is not signed in', () => {
    const target = render();

    expect(byTestId<HTMLInputElement>(target, 'support-reply-email').value).toBe('');
  });
});
