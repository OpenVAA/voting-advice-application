/**
 * The confirm page between a mailed link and its verification, mounted for real against fake component and layout contexts.
 *
 * `t` returns its key. `$app/forms` is replaced by an `enhance` that attaches nothing and keeps the page's submit handler, so the form is inspected rather than posted. Assertions are on the DOM.
 *
 * What this file holds:
 *
 * 1. **The form** — one form, holding the link's token, type and next path in hidden fields, and a Continue button outside it that is tied to it and never disabled; the form carries the head guard's mark, and is marked hydrated once the page has mounted.
 * 2. **A browser with no session** — no notice and no Cancel.
 * 3. **A browser that is signed in** — the notice that continuing signs that account out, and Cancel, a link to the route the load named, beside Continue. The notice names no account.
 * 4. **A verified link** — its redirect is followed by a full load on a page with no project, and by the framework on a page with one.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GUARDED_FORM_ATTRIBUTE, HYDRATED_FORM_ATTRIBUTE } from './earlySubmitGuard';

const mocks = vi.hoisted(() => ({
  /** The submit handler the page gave `enhance`. */
  submit: undefined as undefined | ((input: { cancel: () => void }) => unknown),
  leaveByFullLoad: vi.fn(async () => undefined),
  pageData: { projectId: null as string | null }
}));

vi.mock('$app/forms', () => ({
  enhance: (_form: HTMLFormElement, submit: (input: { cancel: () => void }) => unknown) => {
    mocks.submit = submit;
    return { destroy: () => undefined };
  }
}));
vi.mock('$app/state', () => ({ page: { data: mocks.pageData } }));
vi.mock('#lib/components/preventNavigation/navigationGuards.ts', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  leaveByFullLoad: mocks.leaveByFullLoad
}));

vi.mock('#lib/i18n/index.ts', () => ({ t: (key: string) => key }));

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

const ConfirmPage = (await import('./+page.svelte')).default;

const PAGE = '[data-testid="auth-confirm-page"]';
const CONTINUE = '[data-testid="auth-confirm-continue"]';
const CANCEL = '[data-testid="auth-confirm-cancel"]';
const NOTICE = '[data-testid="auth-confirm-signed-in"]';

/** The cancel route a signed-in browser is offered in these tests. */
const CANCEL_ROUTE = '/fi/admin';

let target: HTMLElement | undefined;
let instance: ReturnType<typeof mount> | undefined;

/**
 * Mount the page with load data.
 * @param data - What the load answered.
 */
function render(data: Record<string, unknown>): HTMLElement {
  target = document.createElement('div');
  document.body.appendChild(target);
  instance = mount(ConfirmPage, { target, props: { data } as never });
  flushSync();
  return target;
}

afterEach(() => {
  if (instance) unmount(instance);
  target?.remove();
  instance = undefined;
  target = undefined;
  mocks.submit = undefined;
  mocks.leaveByFullLoad.mockClear();
});

/** The load's answer for a link opened in a browser with no session. */
const SIGNED_OUT = { tokenHash: 'hash-1', type: 'recovery', next: 'contestant/help', signedIn: false };

/** The load's answer for a link opened in a browser that is signed in. */
const SIGNED_IN = { tokenHash: 'hash-1', type: 'magiclink', next: null, signedIn: true, cancelRoute: CANCEL_ROUTE };

describe('the form', () => {
  it('holds the token, the type and the next path in hidden fields, and Continue is tied to it', () => {
    const root = render(SIGNED_OUT);

    const page = root.querySelector(PAGE);
    expect(page?.getAttribute('data-type')).toBe('recovery');
    const forms = root.querySelectorAll('form');
    expect(forms).toHaveLength(1);
    const form = forms[0];
    expect(form.getAttribute('method')?.toUpperCase()).toBe('POST');
    expect(form.hasAttribute('action')).toBe(false);
    const fields = [...form.querySelectorAll('input')].map((input) => [input.type, input.name, input.value]);
    expect(fields).toEqual([
      ['hidden', 'token_hash', 'hash-1'],
      ['hidden', 'type', 'recovery'],
      ['hidden', 'next', 'contestant/help']
    ]);
    const button = root.querySelector<HTMLButtonElement>(CONTINUE);
    expect(button?.type).toBe('submit');
    expect(button?.getAttribute('form')).toBe(form.id);
    expect(root.textContent).toContain('authConfirm.intro.recovery');
  });

  it('keeps Continue enabled, and marks the guarded form hydrated once the page has mounted', () => {
    const root = render(SIGNED_OUT);

    const button = root.querySelector<HTMLButtonElement>(CONTINUE);
    expect(button?.disabled).toBe(false);
    const form = root.querySelector('form');
    expect(form?.hasAttribute(GUARDED_FORM_ATTRIBUTE)).toBe(true);
    expect(form?.hasAttribute(HYDRATED_FORM_ATTRIBUTE)).toBe(true);
  });

  it('holds no next field for a link that names none', () => {
    const root = render(SIGNED_IN);

    const names = [...root.querySelectorAll('form input')].map((input) => input.getAttribute('name'));
    expect(names).toEqual(['token_hash', 'type']);
  });
});

describe('a browser with no session', () => {
  it('is shown no notice and no Cancel', () => {
    const root = render(SIGNED_OUT);

    expect(root.querySelector(NOTICE)).toBeNull();
    expect(root.querySelector(CANCEL)).toBeNull();
    expect(root.querySelector(CONTINUE)).not.toBeNull();
  });
});

describe('a browser that is signed in', () => {
  it('is told that continuing signs that account out, and is offered Cancel to the route the load named', () => {
    const root = render(SIGNED_IN);

    const notice = root.querySelector(NOTICE);
    expect(notice?.textContent?.trim()).toBe('authConfirm.signedIn');
    const cancel = root.querySelector<HTMLAnchorElement>(CANCEL);
    expect(cancel?.tagName).toBe('A');
    expect(cancel?.getAttribute('href')).toBe(CANCEL_ROUTE);
    expect(cancel?.closest('form')).toBeNull();
    expect(root.querySelector(CONTINUE)).not.toBeNull();
  });
});

describe('a verified link', () => {
  const LOCATION = '/en/admin/password-reset';

  /** Post the form on a page of a project, or of none, and answer it with the action's redirect. */
  async function follow(projectId: string | null) {
    mocks.pageData.projectId = projectId;
    render(SIGNED_OUT);
    const update = vi.fn(async () => undefined);
    const callback = mocks.submit!({ cancel: () => undefined }) as (input: unknown) => Promise<void>;
    await callback({ result: { type: 'redirect', status: 303, location: LOCATION }, update });
    return update;
  }

  it('leaves a page with no project by a full load of the address it leads to', async () => {
    const update = await follow(null);
    expect(mocks.leaveByFullLoad.mock.calls).toEqual([[LOCATION]]);
    expect(update).not.toHaveBeenCalled();
  });

  it('is followed by the framework on a page with a project', async () => {
    const update = await follow('00000000-0000-0000-0000-000000000001');
    expect(update).toHaveBeenCalledOnce();
    expect(mocks.leaveByFullLoad).not.toHaveBeenCalled();
  });
});
