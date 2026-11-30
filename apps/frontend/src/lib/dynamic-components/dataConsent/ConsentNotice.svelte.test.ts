/**
 * `ConsentNotice`, mounted against a fake app context whose `t` returns the key followed by the values of its parameters.
 *
 * What this file holds: the parts of a prompt render as one paragraph each, in order; the sections of a privacy page render as a heading of the chosen level followed by their parts; and a parameter that holds markup renders as text, never as elements.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NoticePart, NoticeSection } from '$lib/analytics/notice';

const { context } = vi.hoisted(() => ({
  context: {
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key} ${Object.values(params).join(' ')}` : key
  }
}));

vi.mock('$lib/contexts/app', () => ({ getAppContext: () => context }));

const ConsentNotice = (await import('./ConsentNotice.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

function render(props: Record<string, unknown>): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(ConsentNotice, { target, props });
  flushSync();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

const PARTS: ReadonlyArray<NoticePart> = [
  { key: 'privacy.notice.prompt.voter.collected' },
  { key: 'privacy.notice.controller', params: { name: 'Example Org', contact: 'privacy@example.org' } },
  { key: 'privacy.notice.retention', params: { days: 90 } }
];

describe('ConsentNotice — parts', () => {
  it('renders one paragraph per part, in order, with its parameters', () => {
    const paragraphs = [...render({ parts: PARTS }).querySelectorAll('p')].map((p) => p.textContent?.trim());
    expect(paragraphs).toEqual([
      'privacy.notice.prompt.voter.collected',
      'privacy.notice.controller Example Org privacy@example.org',
      'privacy.notice.retention 90'
    ]);
  });

  it('renders a parameter holding markup as text', () => {
    const target = render({
      parts: [{ key: 'privacy.notice.controller', params: { name: '<script>alert(1)</script>', contact: '<b>x</b>' } }]
    });
    expect(target.querySelector('script'), 'no script element').toBeNull();
    expect(target.querySelector('b'), 'no b element').toBeNull();
    expect(target.querySelector('p')?.textContent).toContain('<script>alert(1)</script>');
  });
});

describe('ConsentNotice — sections', () => {
  const SECTIONS: ReadonlyArray<NoticeSection> = [
    { id: 'pageview', heading: 'privacy.notice.heading.pageview', parts: [{ key: 'privacy.notice.pageview.gpc' }] },
    { id: 'controller', heading: 'privacy.notice.heading.controller', parts: PARTS.slice(1) }
  ];

  it('renders an h2 per section followed by its parts', () => {
    const target = render({ sections: SECTIONS });
    const sequence = [...target.querySelectorAll('h2, h3, p')].map((el) => `${el.tagName}:${el.textContent?.trim()}`);
    expect(sequence).toEqual([
      'H2:privacy.notice.heading.pageview',
      'P:privacy.notice.pageview.gpc',
      'H2:privacy.notice.heading.controller',
      'P:privacy.notice.controller Example Org privacy@example.org',
      'P:privacy.notice.retention 90'
    ]);
  });

  it('renders the headings at the level asked for', () => {
    const target = render({ sections: SECTIONS, headingLevel: 3 });
    expect(target.querySelectorAll('h2')).toHaveLength(0);
    expect(target.querySelectorAll('h3')).toHaveLength(2);
  });

  it('passes its attributes to the root element', () => {
    const target = render({ parts: PARTS, 'data-testid': 'notice', class: 'extra' });
    const root = target.querySelector('[data-testid="notice"]');
    expect(root).not.toBeNull();
    expect(root?.classList.contains('extra')).toBe(true);
  });
});
