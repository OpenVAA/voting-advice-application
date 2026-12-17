/**
 * `StatusBanner.svelte`: the always-mounted live region, the role of each mode, the border and icon of each tone, the forwarding of test ids and children, and the dismissal of success and error messages with where focus goes after it.
 */

import { createRawSnippet, flushSync, mount, tick, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { StatusBannerProps, StatusBannerTone } from './StatusBanner.type';

function t(key: string): string {
  return key;
}

vi.mock('#lib/contexts/app/index.ts', () => ({
  getAppContext: () => ({ t })
}));

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t })
}));

vi.mock('../../../components/icon/svg/material/close.ts', () => ({ default: '<path data-icon="close"></path>' }));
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

describe('StatusBanner dismissal', () => {
  /** The dismiss button of the banner, found by its name. */
  function dismissButton(target: HTMLElement): HTMLButtonElement | null {
    return target.querySelector<HTMLButtonElement>('button[aria-label="adminApp.kit.statusBanner.dismiss"]');
  }

  async function press(button: HTMLButtonElement): Promise<void> {
    button.click();
    flushSync();
    await tick();
  }

  for (const [mode, tone] of [
    ['live', 'success'],
    ['live', 'error'],
    ['alert', 'error'],
    ['alert', 'success']
  ] as const) {
    it(`ends a ${mode} ${tone} banner with a Dismiss message button`, async () => {
      const { target } = await render({ mode, tone, message: 'Saved.' });
      const button = dismissButton(target)!;
      expect(button).not.toBeNull();
      expect(box(target)!.lastElementChild).toBe(button);
      await expectNoAxeViolations(target);
    });
  }

  for (const [mode, tone] of [
    ['static', 'error'],
    ['live', 'info'],
    ['live', 'warning']
  ] as const) {
    it(`renders no dismiss button on a ${mode} ${tone} banner by default`, async () => {
      const { target } = await render({ mode, tone, message: 'Message' });
      expect(dismissButton(target)).toBeNull();
    });
  }

  it('renders a dismiss button on a static or info banner that asks for one, and none when dismissible is false', async () => {
    const { target: a } = await render({ mode: 'static', tone: 'warning', message: 'M', dismissible: true });
    expect(dismissButton(a)).not.toBeNull();
    const { target: b } = await render({ tone: 'info', message: 'M', dismissible: true });
    expect(dismissButton(b)).not.toBeNull();
    const { target: c } = await render({ tone: 'success', message: 'M', dismissible: false });
    expect(dismissButton(c)).toBeNull();
  });

  it('names the dismiss button after the banner test id, else status-banner-dismiss', async () => {
    const { target: a } = await render({
      tone: 'success',
      message: 'M',
      'data-testid': 'outcome'
    } as StatusBannerProps);
    expect(a.querySelector('[data-testid="outcome-dismiss"]')).toBe(dismissButton(a));
    const { target: b } = await render({ tone: 'success', message: 'M' });
    expect(b.querySelector('[data-testid="status-banner-dismiss"]')).toBe(dismissButton(b));
  });

  it('hides the box on a press, keeps the live region mounted and calls onDismiss', async () => {
    const onDismiss = vi.fn();
    const { target } = await render({
      tone: 'success',
      message: 'Saved.',
      onDismiss,
      'data-testid': 'b'
    } as StatusBannerProps);
    const outer = target.querySelector('[data-testid="b"]')!;
    await press(dismissButton(target)!);
    expect(box(target)).toBeNull();
    expect(target.querySelector('[data-testid="b"]')).toBe(outer);
    expect(outer.getAttribute('role')).toBe('status');
    expect(outer.textContent?.trim()).toBe('');
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('is a plain button, so a press inside a form does not submit the form', async () => {
    const { target } = await render({ tone: 'success', message: 'Saved.' });
    const form = document.createElement('form');
    target.replaceWith(form);
    form.append(target);
    const submitted = vi.fn((event: Event) => event.preventDefault());
    form.addEventListener('submit', submitted);
    expect(dismissButton(target)!.getAttribute('type')).toBe('button');
    await press(dismissButton(target)!);
    expect(submitted).not.toHaveBeenCalled();
    teardown.push(() => form.remove());
  });

  it('shows the same text again after the message is cleared', async () => {
    const { target, props } = await render({ tone: 'error', message: 'Failed.' });
    await press(dismissButton(target)!);
    expect(box(target)).toBeNull();
    props.message = '';
    flushSync();
    await tick();
    props.message = 'Failed.';
    flushSync();
    await tick();
    expect(box(target)).not.toBeNull();
  });

  it('keeps the same text hidden under the same dismissKey and shows it under a new one', async () => {
    const { target, props } = await render({ tone: 'error', message: 'Failed.', dismissKey: 1 });
    await press(dismissButton(target)!);
    props.dismissKey = 1;
    flushSync();
    await tick();
    expect(box(target)).toBeNull();
    props.dismissKey = 2;
    flushSync();
    await tick();
    expect(box(target)).not.toBeNull();
  });

  it('hides the text under an object dismissKey, such as an action reply', async () => {
    const target = document.body.appendChild(document.createElement('div'));
    const component = mount(StatusBanner, {
      target,
      props: { tone: 'error', message: 'Failed.', dismissKey: { type: 'refused' } }
    });
    flushSync();
    teardown.push(() => {
      unmount(component);
      target.remove();
    });
    await press(dismissButton(target)!);
    expect(box(target)).toBeNull();
  });

  it('shows a banner with only children on mount', async () => {
    const children = createRawSnippet(() => ({ render: () => '<a href="/admin/jobs">Open the jobs</a>' }));
    const { target } = await render({ tone: 'success', children });
    expect(box(target)).not.toBeNull();
    expect(dismissButton(target)).not.toBeNull();
  });

  it('puts messageId on the message span and leaves an empty element with that id after a dismiss', async () => {
    const { target } = await render({
      tone: 'error',
      message: 'Failed.',
      messageId: 'msg',
      'data-testid': 'b'
    } as StatusBannerProps);
    const outer = target.querySelector('[data-testid="b"]')!;
    expect(outer.id).toBe('');
    const span = target.querySelector('#msg')!;
    expect(span.tagName).toBe('SPAN');
    expect(span.textContent).toBe('Failed.');
    expect(span.contains(dismissButton(target))).toBe(false);
    await press(dismissButton(target)!);
    const after = target.querySelector('#msg');
    expect(after).not.toBeNull();
    expect(after!.textContent).toBe('');
  });

  it("moves focus to the caller's target", async () => {
    const other = document.body.appendChild(document.createElement('button'));
    teardown.push(() => other.remove());
    const { target } = await render({ tone: 'success', message: 'Saved.', focusAfterDismiss: () => other });
    await press(dismissButton(target)!);
    expect(document.activeElement).toBe(other);
  });

  it("moves focus inside a dialog to the dialog's first focusable control after the banner", async () => {
    const dialog = document.body.appendChild(document.createElement('dialog'));
    dialog.setAttribute('open', '');
    const before = dialog.appendChild(document.createElement('button'));
    before.textContent = 'Before';
    const host = dialog.appendChild(document.createElement('div'));
    const after = dialog.appendChild(document.createElement('input'));
    after.setAttribute('aria-label', 'After');
    const close = dialog.appendChild(document.createElement('button'));
    close.textContent = 'Close';
    teardown.push(() => dialog.remove());
    const component = mount(StatusBanner, { target: host, props: { tone: 'error', message: 'Refused.' } });
    flushSync();
    await tick();
    teardown.push(() => unmount(component));
    await press(dismissButton(host)!);
    expect(document.activeElement).toBe(after);
  });

  it("moves focus inside a dialog to its last control when nothing follows the banner's controls", async () => {
    const dialog = document.body.appendChild(document.createElement('dialog'));
    dialog.setAttribute('open', '');
    const host = dialog.appendChild(document.createElement('div'));
    const close = dialog.appendChild(document.createElement('button'));
    close.textContent = 'Close';
    teardown.push(() => dialog.remove());
    const component = mount(StatusBanner, { target: host, props: { tone: 'error', message: 'Refused.' } });
    flushSync();
    await tick();
    teardown.push(() => unmount(component));
    await press(dismissButton(host)!);
    expect(document.activeElement).toBe(close);
  });

  it("moves focus to the page's h1 outside a dialog", async () => {
    const h1 = document.body.appendChild(document.createElement('h1'));
    h1.textContent = 'Page';
    teardown.push(() => h1.remove());
    const { target } = await render({ tone: 'success', message: 'Saved.' });
    await press(dismissButton(target)!);
    expect(document.activeElement).toBe(h1);
  });
});
