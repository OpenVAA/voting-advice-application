/**
 * `StatusBanner.svelte`: the always-mounted live region, the role of each mode, the border and icon of each tone and the forwarding of test ids and children.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { StatusBannerProps, StatusBannerTone } from './StatusBanner.type';

vi.mock('../../../components/icon/svg/material/info.ts', () => ({ default: '<path data-icon="info"></path>' }));
vi.mock('../../../components/icon/svg/material/check.ts', () => ({ default: '<path data-icon="check"></path>' }));
vi.mock('../../../components/icon/svg/material/warning.ts', () => ({ default: '<path data-icon="warning"></path>' }));
vi.mock('../../../components/icon/svg/material/priority_high.ts', () => ({
  default: '<path data-icon="important"></path>'
}));

const StatusBanner = (await import('./StatusBanner.svelte')).default;

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount the banner with reactive props and return its target and the props. */
async function render(initial: StatusBannerProps): Promise<{ target: HTMLElement; props: StatusBannerProps }> {
  const target = document.body.appendChild(document.createElement('div'));
  const props = $state(initial);
  const component = mount(StatusBanner, { target, props });
  flushSync();
  await tick();
  teardown.push(() => {
    unmount(component);
    target.remove();
  });
  return { target, props };
}

/** Let the icon's dynamic import reach the svg. */
async function settle(): Promise<void> {
  for (let i = 0; i < 5; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync();
}

/** The banner's box, which carries the tone's border. */
function box(target: HTMLElement): HTMLElement | null {
  return target.querySelector('.border-s-4');
}

describe('StatusBanner', () => {
  it('keeps an empty live region mounted and renders the box inside the same element when a message arrives', async () => {
    const { target, props } = await render({ 'data-testid': 'banner' } as StatusBannerProps);
    const outer = target.querySelector('[data-testid="banner"]')!;
    expect(outer.getAttribute('role')).toBe('status');
    expect(outer.getAttribute('aria-live')).toBe('polite');
    expect(outer.getAttribute('aria-atomic')).toBe('true');
    expect(outer.children.length).toBe(0);
    expect(outer.textContent?.trim()).toBe('');
    expect(outer.querySelector('svg')).toBeNull();
    await expectNoAxeViolations(target);

    props.message = 'The invitation was sent.';
    flushSync();
    await tick();
    expect(target.querySelector('[data-testid="banner"]')).toBe(outer);
    expect(box(target)).not.toBeNull();
    expect(outer.textContent).toContain('The invitation was sent.');
    await expectNoAxeViolations(target);
  });

  const TONES: Array<[StatusBannerTone, string, string]> = [
    ['info', 'border-info', 'info'],
    ['success', 'border-success', 'check'],
    ['warning', 'border-warning', 'warning'],
    ['error', 'border-error', 'important']
  ];

  for (const [tone, border, icon] of TONES) {
    it(`renders the ${tone} tone with ${border} and the ${icon} icon`, async () => {
      const { target } = await render({ tone, message: 'Message' });
      const element = box(target)!;
      for (const cls of [
        border,
        'border-s-4',
        'bg-base-200',
        'p-md',
        'text-base-content',
        'rounded-box',
        'flex',
        'items-start',
        'gap-sm'
      ])
        expect(element.classList).toContain(cls);
      const svg = element.querySelector('svg')!;
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      await settle();
      expect(svg.querySelector('path')?.getAttribute('data-icon')).toBe(icon);
      await expectNoAxeViolations(target);
    });
  }

  it('has role="alert" and no polite live attribute in alert mode', async () => {
    const { target } = await render({
      mode: 'alert',
      tone: 'error',
      message: 'Failed',
      'data-testid': 'b'
    } as StatusBannerProps);
    const outer = target.querySelector('[data-testid="b"]')!;
    expect(outer.getAttribute('role')).toBe('alert');
    expect(outer.getAttribute('aria-live')).toBeNull();
    await expectNoAxeViolations(target);
  });

  it('has no role in static mode', async () => {
    const { target } = await render({
      mode: 'static',
      tone: 'warning',
      message: 'Select an election first',
      'data-testid': 'b'
    } as StatusBannerProps);
    const outer = target.querySelector('[data-testid="b"]')!;
    expect(outer.hasAttribute('role')).toBe(false);
    expect(outer.getAttribute('aria-live')).toBeNull();
    expect(outer.textContent).toContain('Select an election first');
    await expectNoAxeViolations(target);
  });

  it('puts the test id and class on the outer element and renders children after the message', async () => {
    const children = createRawSnippet(() => ({ render: () => '<a href="/admin/jobs">Open the jobs</a>' }));
    const { target } = await render({
      message: 'Done',
      children,
      class: 'mb-md',
      'data-testid': 'outcome'
    } as StatusBannerProps);
    const outer = target.querySelector('[data-testid="outcome"]')!;
    expect(outer).toBe(target.firstElementChild);
    expect(outer.classList).toContain('mb-md');
    const span = [...outer.querySelectorAll('span')].find((s) => s.textContent === 'Done')!;
    const link = outer.querySelector('a')!;
    expect(span.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await expectNoAxeViolations(target);
  });
});
