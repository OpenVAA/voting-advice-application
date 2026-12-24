/**
 * The error page, mounted for real against the English error catalogue.
 *
 * `t` reads `messages/en/error.json` and answers any other key with the key itself, as the real wrapper does for a key with no message. Assertions are on the rendered heading and the document title, and on the support form the page holds, which reads an app context that has no settings here: the page must offer support when the app's data could not be read.
 */

import { staticSettings } from '@openvaa/app-shared';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { page } from '$app/state';
import errorMessages from '../../messages/en/error.json';

const { t } = vi.hoisted(() => ({ t: vi.fn() }));

vi.mock('#lib/i18n/index.ts', () => ({ t }));

// The support form's app context: no settings, as on a page whose data could not be read.
vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({
    t: (key: string) => key,
    locale: 'en',
    appType: { current: 'voter' }
  })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t, darkMode: false })
}));

vi.mock('#lib/contexts/layout/index.ts', () => ({
  getLayoutContext: () => ({
    video: { hasContent: false },
    setRouteTitle: () => undefined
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

const ErrorPage = (await import('./+error.svelte')).default;

const catalogue: Record<string, string> = errorMessages.error;

/** The English message of an `error.*` key, or the key itself when the catalogue has none. */
function translate(key: string): string {
  const [namespace, name] = key.split('.', 2);
  return namespace === 'error' && name in catalogue ? catalogue[name] : key;
}

let teardown: Array<() => void> = [];

/** Set the status and error the stubbed `page` answers with. */
function setError(status: number, error: App.Error | null): void {
  const stub = page as { status: number; error: App.Error | null };
  stub.status = status;
  stub.error = error;
}

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  setError(200, null);
  page.data = {};
  delete document.body.dataset.projectId;
  sessionStorage.clear();
  vi.resetAllMocks();
});

function render(status: number, error: App.Error | null): HTMLElement {
  t.mockImplementation(translate);
  setError(status, error);
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(ErrorPage, { target, props: {} as never });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function heading(target: HTMLElement): string | undefined {
  return target.querySelector('h1')?.textContent?.trim();
}

describe('the error page title', () => {
  it('shows the translated message of a 404 whose error carries only the status', () => {
    const target = render(404, { status: 404, message: '404' });
    expect(heading(target)).toBe('Page not found, sorry!');
    expect(document.title).toContain('Page not found, sorry!');
  });

  it('shows the translated message of a 500 whose error carries only the status', () => {
    const target = render(500, { status: 500, message: '500' });
    expect(heading(target)).toBe('Internal server error, sorry!');
  });

  it('shows the default message for a status the catalogue has no message for', () => {
    const target = render(418, { status: 418, message: '418' });
    expect(heading(target)).toBe('Something went wrong, sorry!');
  });

  it("shows a load's own message as it is", () => {
    const target = render(404, { status: 404, message: 'No such election' });
    expect(heading(target)).toBe('No such election');
  });
});

describe('the error page’s support form', () => {
  const PROJECT = '00000000-0000-4000-8000-0000000000aa';

  /** The disclosure that holds the form. */
  function disclosure(target: HTMLElement): HTMLDetailsElement {
    const found = target.querySelector<HTMLDetailsElement>('details[data-testid="error-support"]');
    if (!found) throw new Error('No support disclosure');
    return found;
  }

  /** Open the disclosure by its summary, and wait for its `toggle` event, which the browser fires in a later task. */
  async function open(target: HTMLElement): Promise<void> {
    const details = disclosure(target);
    const toggled = new Promise((resolve) => details.addEventListener('toggle', resolve, { once: true }));
    details.querySelector('summary')!.click();
    expect(details.open).toBe(true);
    await toggled;
    flushSync();
  }

  it('offers a closed disclosure named Contact support, which holds no form until it is opened', () => {
    page.data = { projectId: PROJECT };
    const target = render(500, { status: 500, message: '500' });

    const details = disclosure(target);
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')?.textContent?.trim()).toBe('support.contactSupport');
    expect(target.querySelector('[data-testid="support-form"]')).toBeNull();
  });

  it('shows the inline form, with the error’s status in its details, once opened', async () => {
    page.data = { projectId: PROJECT };
    const target = render(404, { status: 404, message: '404' });
    await open(target);

    const form = disclosure(target).querySelector('[data-testid="support-form"]');
    expect(form).not.toBeNull();
    expect(form!.querySelector('[data-context-key="error_status"]')?.textContent).toBe('404');
    // The inline form has no Close button.
    expect(form!.textContent).not.toContain('support.close');
    expect(disclosure(target).textContent).toContain('support.errorPageLead');
  });

  it('renders with no settings and no project, and offers an email to the static address', async () => {
    const target = render(500, { status: 500, message: '500' });
    await open(target);

    const mailto = target.querySelector<HTMLAnchorElement>('[data-testid="send-fallback-mailto"]');
    expect(mailto).not.toBeNull();
    expect(mailto!.getAttribute('href')!.startsWith(`mailto:${staticSettings.admin.email}?`)).toBe(true);
  });
});
