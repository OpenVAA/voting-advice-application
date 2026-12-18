/**
 * `ContactSupport`, mounted for real against a fake app context, in the Contestant App and in the Admin App.
 *
 * The fake context builds routes with the real `buildRoute` from an empty set of route params: a link into the pages of an entity would throw here as it does in the app. The entity the block hands over is read from the stubbed `page.params`. Outside the Contestant App there is no Help page, so there the block opens the support form whatever its action says.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildRoute } from '#lib/routes/index.ts';
import { page } from '$app/state';
import type { RouteOptions } from '#lib/routes/index.ts';

const SUPPORT_EMAIL = 'support@example.org';
const ENTITY_ID = '00000000-0000-4000-8000-0000000000cc';

const { app, openSupport } = vi.hoisted(() => ({
  app: { type: 'contestant' as 'contestant' | 'admin' },
  openSupport: { fn: (() => undefined) as (input?: unknown) => void }
}));

vi.mock('#lib/contexts/app/index.ts', () => {
  // The sentences the cases render, each with the placeholder the block fills. Every other key translates to itself.
  const sentences: Record<string, string> = {
    'contestantApp.help.supportEmailSubject': 'Support Request: {appName}',
    'test.sentence': 'If the problem persists, {contactSupportLink}.',
    'test.hostile': '<img src="x" onerror="alert(1)">Ask {contactSupportLink}<script>alert(2)</script>'
  };
  return {
    getAppContext: () => ({
      appType: {
        get current() {
          return app.type;
        }
      },
      t: (key: string, params: Record<string, unknown> = {}) =>
        (sentences[key] ?? key).replace(/\{(\w+)\}/g, (match, name: string) =>
          name in params ? String(params[name]) : match
        ),
      getRoute: { current: (options: RouteOptions) => buildRoute(options, { params: {} }) },
      openSupport: {
        get current() {
          return openSupport.fn;
        }
      },
      appSettings: {
        admin: { email: SUPPORT_EMAIL },
        contestantApp: { servedEntityTypes: { candidate: { registrationModes: [] } } }
      }
    })
  };
});

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const { ContactSupport, SUPPORT_ANCHOR } = await import('.');

const BUTTON = '[data-testid="contestant-contact-support"]';
const SENTENCE = '[data-testid="support-sentence"]';

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
  app.type = 'contestant';
  page.params = {};
  vi.restoreAllMocks();
});

/** Replace the opener of the support dialog with a spy. */
function spyOpen() {
  const spy = vi.fn();
  openSupport.fn = spy;
  return spy;
}

/** Mount the block and return the element it was mounted into. */
function render(props: Record<string, unknown> = {}): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(ContactSupport, { target, props: props as never });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

describe('ContactSupport', () => {
  it('links to the support section of the Help page by default', () => {
    const target = render();

    const buttons = target.querySelectorAll<HTMLAnchorElement>(BUTTON);
    expect(buttons).toHaveLength(1);
    const button = buttons[0];
    expect(button.tagName).toBe('A');
    expect(SUPPORT_ANCHOR).toBe('support');
    expect(button.getAttribute('href')).toBe('/contestant/help#support');
    expect(button.hasAttribute('target')).toBe(false);
    expect(button.textContent).toContain('contestantApp.common.contactSupport');
  });

  it('opens the support form with the given failure when asked, and builds no email link', () => {
    const open = spyOpen();
    const target = render({ action: 'email', failure: 'read-failure' });

    const buttons = target.querySelectorAll<HTMLElement>(BUTTON);
    expect(buttons).toHaveLength(1);
    expect(buttons[0].tagName).toBe('BUTTON');
    expect(buttons[0].getAttribute('type')).toBe('button');
    expect(buttons[0].hasAttribute('href')).toBe(false);
    expect(target.querySelector('[href^="mailto:"]')).toBeNull();
    buttons[0].click();
    expect(open).toHaveBeenCalledOnce();
    expect(open).toHaveBeenCalledWith({ failure: 'read-failure' });
  });

  it('hands over the entity the route names', () => {
    const open = spyOpen();
    page.params = { entityType: 'candidate', entityId: ENTITY_ID };
    const target = render({ action: 'email' });

    target.querySelector<HTMLElement>(BUTTON)!.click();
    expect(open).toHaveBeenCalledWith({ entity: { type: 'candidate', id: ENTITY_ID } });
  });

  it.each([
    ['an id that is not a uuid', { entityType: 'candidate', entityId: 'not-a-uuid' }],
    ['an entity type the app does not serve', { entityType: 'alliance', entityId: ENTITY_ID }],
    ['no entity', {}]
  ])('hands over no entity for %s', (_, params) => {
    const open = spyOpen();
    // An address the route matcher refuses is set here as the stub allows, to show the block checks it too.
    page.params = params as typeof page.params;
    const target = render({ action: 'email' });

    target.querySelector<HTMLElement>(BUTTON)!.click();
    expect(open).toHaveBeenCalledOnce();
    expect(open.mock.calls[0][0]).not.toHaveProperty('entity');
  });

  it('carries the entity the route names into the link to the Help page', () => {
    page.params = { entityType: 'candidate', entityId: ENTITY_ID };
    const target = render();

    expect(target.querySelector(BUTTON)!.getAttribute('href')).toBe(
      `/contestant/help?entityType=candidate&entityId=${ENTITY_ID}#support`
    );
  });

  it('renders a lead-in above the button', () => {
    const target = render({
      children: createRawSnippet(() => ({ render: () => '<p data-testid="lead-in">When to contact support</p>' }))
    });

    const leadIn = target.querySelector('[data-testid="lead-in"]');
    const button = target.querySelector(BUTTON);
    expect(leadIn).not.toBeNull();
    expect(button).not.toBeNull();
    expect(leadIn!.compareDocumentPosition(button!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('merges the caller’s class and attributes into its root', () => {
    const target = render({ class: 'mt-lg', id: SUPPORT_ANCHOR });

    const root = target.firstElementChild as HTMLElement;
    expect(root.tagName).toBe('DIV');
    expect(root.id).toBe('support');
    for (const cls of ['mt-lg', 'flex', 'w-full', 'flex-col', 'items-center', 'gap-md'])
      expect(root.classList, cls).toContain(cls);
  });

  it.each(['help', 'email'] as const)(
    'leaves the icon where the button puts it when no position is given (%s)',
    (action) => {
      const target = render({ action });

      const button = target.querySelector<HTMLElement>(BUTTON)!;
      expect(button.classList).toContain('flex-row-reverse');
      expect(target.firstElementChild!.hasAttribute('iconpos')).toBe(false);
    }
  );

  it.each(['help', 'email'] as const)('puts the icon of its button where the caller asks (%s)', (action) => {
    const target = render({ action, iconPos: 'left' });

    const buttons = target.querySelectorAll<HTMLElement>(BUTTON);
    expect(buttons).toHaveLength(1);
    expect(buttons[0].classList).toContain('flex-row');
    expect(buttons[0].classList).not.toContain('flex-row-reverse');
    expect(target.firstElementChild!.hasAttribute('iconpos')).toBe(false);
  });

  it.each(['help', 'email'] as const)('gives its button its default icon when no icon is given (%s)', (action) => {
    const target = render({ action });

    expect(target.querySelector(BUTTON)!.querySelectorAll('svg')).toHaveLength(1);
  });

  it.each(['help', 'email'] as const)('gives its button no icon when the icon is null (%s)', (action) => {
    const target = render({ action, icon: null });

    const button = target.querySelector<HTMLElement>(BUTTON)!;
    expect(button.querySelectorAll('svg')).toHaveLength(0);
    expect(button.textContent).toContain('contestantApp.common.contactSupport');
    expect(target.firstElementChild!.hasAttribute('icon')).toBe(false);
  });

  describe('with a sentence', () => {
    it('renders the sentence with a link to the support section of the Help page in place of its placeholder, and no button', () => {
      const target = render({ sentence: 'test.sentence', 'data-testid': 'support-sentence' });

      const sentence = one(target, SENTENCE);
      expect(sentence.tagName).toBe('P');
      expect(sentence.textContent?.trim()).toBe('If the problem persists, contestantApp.common.contactSupportLink.');
      const links = sentence.querySelectorAll('a');
      expect(links).toHaveLength(1);
      expect(links[0].getAttribute('href')).toBe('/contestant/help#support');
      expect(links[0].textContent).toBe('contestantApp.common.contactSupportLink');
      expect(target.querySelectorAll(BUTTON)).toHaveLength(0);
    });

    it('opens the support form with the given failure from the sentence’s own words when asked', () => {
      const open = spyOpen();
      const target = render({
        sentence: 'test.sentence',
        action: 'email',
        failure: 'email-sent',
        'data-testid': 'support-sentence'
      });

      const sentence = one(target, SENTENCE);
      expect(sentence.textContent?.trim()).toBe('If the problem persists, contestantApp.common.contactSupportLink.');
      expect(sentence.querySelectorAll('a')).toHaveLength(0);
      const controls = sentence.querySelectorAll<HTMLButtonElement>('button');
      expect(controls).toHaveLength(1);
      expect(controls[0].getAttribute('type')).toBe('button');
      expect(controls[0].textContent).toBe('contestantApp.common.contactSupportLink');
      expect(target.querySelector('[href^="mailto:"]')).toBeNull();
      expect(target.querySelectorAll(BUTTON)).toHaveLength(0);
      controls[0].click();
      expect(open).toHaveBeenCalledOnce();
      expect(open).toHaveBeenCalledWith({ failure: 'email-sent' });
    });

    it('opens nothing on a press of the sentence’s other words', () => {
      const open = spyOpen();
      const target = render({ sentence: 'test.sentence', action: 'email', 'data-testid': 'support-sentence' });

      one(target, SENTENCE).click();
      expect(open).not.toHaveBeenCalled();
    });

    it('renders no script or event handler a translation carries, and keeps the link', () => {
      const target = render({ sentence: 'test.hostile', 'data-testid': 'support-sentence' });

      const sentence = one(target, SENTENCE);
      expect(sentence.textContent).toContain('Ask contestantApp.common.contactSupportLink');
      expect(sentence.querySelector('script')).toBeNull();
      expect(sentence.querySelector('[onerror]')).toBeNull();
      expect(sentence.querySelectorAll('a')).toHaveLength(1);
      expect(sentence.querySelector('a')!.getAttribute('href')).toBe('/contestant/help#support');
    });

    it('merges the caller’s class into the sentence', () => {
      const target = render({ sentence: 'test.sentence', 'data-testid': 'support-sentence', class: 'mt-lg' });

      const sentence = one(target, SENTENCE);
      expect(sentence.tagName).toBe('P');
      expect(sentence.classList).toContain('mt-lg');
    });
  });
});

describe('ContactSupport in the Admin App', () => {
  it.each(['help', 'email'] as const)(
    'opens the support form, with no entity even when the route names one, whatever the action (%s)',
    (action) => {
      app.type = 'admin';
      page.params = { entityType: 'candidate', entityId: ENTITY_ID };
      const open = spyOpen();
      const target = render({ action, failure: 'sign-in' });

      const buttons = target.querySelectorAll<HTMLElement>(BUTTON);
      expect(buttons).toHaveLength(1);
      expect(buttons[0].tagName).toBe('BUTTON');
      expect(target.querySelector('[href^="mailto:"]')).toBeNull();
      buttons[0].click();
      expect(open).toHaveBeenCalledWith({ failure: 'sign-in' });
      expect(open.mock.calls[0][0]).not.toHaveProperty('entity');
    }
  );

  it('opens the support form from the sentence, not a Help page', () => {
    app.type = 'admin';
    const open = spyOpen();
    const target = render({ sentence: 'test.sentence', 'data-testid': 'support-sentence' });

    const sentence = one(target, SENTENCE);
    expect(sentence.querySelectorAll('a')).toHaveLength(0);
    sentence.querySelector<HTMLButtonElement>('button')!.click();
    expect(open).toHaveBeenCalledOnce();
  });
});

/** The one element the selector finds below the target. */
function one(target: ParentNode, selector: string): HTMLElement {
  const found = target.querySelectorAll<HTMLElement>(selector);
  expect(found.length, `exactly one ${selector} should be rendered`).toBe(1);
  return found[0];
}
