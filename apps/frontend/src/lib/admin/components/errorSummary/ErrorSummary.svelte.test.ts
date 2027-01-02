/**
 * `ErrorSummary.svelte`: the count and links of a failed submit, the button that lists several, the focus it takes when mounted and the focus its links move to the fields.
 */

import { flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { ErrorSummaryProps } from './ErrorSummary.type';

function t(key: string, params?: Record<string, unknown>): string {
  return params ? `${key}${JSON.stringify(params)}` : key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

const ErrorSummary = (await import('./ErrorSummary.svelte')).default;

const ERRORS = [
  { fieldId: 'first', message: 'Enter a first name' },
  { fieldId: 'email', message: 'Enter an email address' }
];

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount the summary above a form whose controls carry the ids the errors name. */
async function render(props: ErrorSummaryProps): Promise<HTMLElement> {
  const target = document.body.appendChild(document.createElement('div'));
  const form = document.createElement('form');
  form.innerHTML =
    '<label for="first">First name</label><input id="first" type="text" />' +
    '<label for="email">Email</label><input id="email" type="email" />';
  const summaryTarget = target.appendChild(document.createElement('div'));
  target.appendChild(form);
  const component = mount(ErrorSummary, { target: summaryTarget, props });
  flushSync();
  await tick();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return target;
}

function toggle(target: HTMLElement): HTMLElement | null {
  return target.querySelector('[data-testid="admin-error-summary-toggle"]');
}

describe('ErrorSummary', () => {
  it('renders a focusable region named by the count of errors, which a button lists as links, and no alert role', async () => {
    const target = await render({ errors: ERRORS, id: 's' });
    const summary = target.querySelector('[tabindex="-1"]')!;
    expect(summary.getAttribute('aria-labelledby')).toBe('s-heading');
    const heading = target.querySelector('h2#s-heading')!;
    expect(heading.textContent).toBe('adminApp.components.errorSummary.toFix{"count":2}');
    expect(summary.querySelector('ul')).toBeNull();
    expect(toggle(target)!.getAttribute('aria-expanded')).toBe('false');
    toggle(target)!.click();
    flushSync();
    expect(toggle(target)!.getAttribute('aria-expanded')).toBe('true');
    const links = [...summary.querySelectorAll('ul a')];
    expect(links.map((a) => [a.getAttribute('href'), a.textContent])).toEqual([
      ['#first', 'Enter a first name'],
      ['#email', 'Enter an email address']
    ]);
    expect(target.querySelector('[role="alert"]')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('shows the only error itself, with no button', async () => {
    const target = await render({ errors: [ERRORS[0]] });
    expect(target.querySelector('ul a')!.textContent).toBe('Enter a first name');
    expect(toggle(target)).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('takes focus when mounted', async () => {
    const target = await render({ errors: ERRORS });
    expect(document.activeElement).toBe(target.querySelector('[tabindex="-1"]'));
    await expectNoAxeViolations(target);
  });

  it('does not take focus when focusOnMount is false', async () => {
    const target = await render({ errors: ERRORS, focusOnMount: false });
    expect(document.activeElement).not.toBe(target.querySelector('[tabindex="-1"]'));
    await expectNoAxeViolations(target);
  });

  it('moves focus to the field a link names, scrolls it into view and prevents the navigation', async () => {
    const target = await render({ errors: [ERRORS[1]] });
    const field = target.querySelector('#email') as HTMLInputElement;
    const scrollIntoView = vi.fn();
    field.scrollIntoView = scrollIntoView;
    const link = target.querySelector('a[href="#email"]') as HTMLAnchorElement;
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(click);
    flushSync();
    expect(click.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(field);
    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
    await expectNoAxeViolations(target);
  });

  it('renders nothing without errors', async () => {
    const target = await render({ errors: [] });
    expect(target.querySelector('[tabindex="-1"]')).toBeNull();
    expect(target.querySelector('h2')).toBeNull();
    await expectNoAxeViolations(target);
  });
});
