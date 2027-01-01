/**
 * `Button` with and without a label suffix, mounted for real against a fake component context whose `t` returns its key.
 *
 * Assertions are on the DOM, never on component state.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'svelte';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key, darkMode: false })
}));

const { Button } = await import('.');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount a button and return it. */
function render(props: Record<string, unknown>): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const mounted = mount(Button as Component<never>, { target, props: props as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return target.querySelector<HTMLElement>('button, a') ?? (target.firstElementChild as HTMLElement);
}

/** The text of an element with its runs of white space read as one space. */
function textOf(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

describe('Button — the label suffix', () => {
  it('follows the text, inside the label, in normal weight and the secondary colour', () => {
    const button = render({ text: 'Send again', suffix: '(in 12s)' });

    const suffix = [...button.querySelectorAll('span')].find((span) => textOf(span) === '(in 12s)');
    expect(suffix).toBeDefined();
    expect(suffix?.classList.contains('font-normal')).toBe(true);
    expect(suffix?.classList.contains('text-secondary')).toBe(true);
    expect(suffix?.parentElement?.textContent?.trim().startsWith('Send again')).toBe(true);
  });

  it('is part of the button’s name: the text, a space, the suffix', () => {
    const button = render({ text: 'Send again', suffix: '(in 12s)' });

    expect(textOf(button)).toBe('Send again (in 12s)');
    expect(button.hasAttribute('aria-label')).toBe(false);
  });

  it('carries the attributes given for it', () => {
    const button = render({
      text: 'Send again',
      suffix: '(in 12s)',
      suffixProps: { id: 'the-suffix', 'data-testid': 'the-suffix-test-id' }
    });

    const suffix = button.querySelector<HTMLElement>('#the-suffix');
    expect(suffix?.getAttribute('data-testid')).toBe('the-suffix-test-id');
    expect(textOf(suffix)).toBe('(in 12s)');
    expect(suffix?.classList.contains('font-normal')).toBe(true);
  });

  it('is the suffix as text, never as markup', () => {
    const button = render({ text: 'Send again', suffix: '<b>(in 12s)</b>' });

    expect(button.querySelector('b')).toBeNull();
    expect(textOf(button)).toBe('Send again <b>(in 12s)</b>');
  });
});

describe('Button — the disabled colour', () => {
  const DISABLED_VARIANTS = [
    'group-disabled:text-neutral/20',
    'group-aria-disabled:text-neutral/20',
    'group-[.disabled]:text-neutral/20'
  ];

  /** The variants of the disabled colour an element carries. */
  function disabledVariantsOf(element: Element | null | undefined): Array<string> {
    return DISABLED_VARIANTS.filter((variant) => element?.classList.contains(variant));
  }

  /** The child of a button that holds its text, which is the one that holds no icon. */
  function labelOf(button: HTMLElement): Element | undefined {
    return [...button.children].find((child) => !child.querySelector('svg'));
  }

  it('is on the icon', () => {
    const button = render({ text: 'Go', icon: 'locked', disabled: true });

    expect(disabledVariantsOf(button.querySelector('svg'))).toEqual(DISABLED_VARIANTS);
  });

  it('is on the label', () => {
    const button = render({ text: 'Go', icon: 'locked', disabled: true });

    expect(disabledVariantsOf(labelOf(button))).toEqual(DISABLED_VARIANTS);
  });

  it('is not on the element around the icon, which also holds the badge', () => {
    const button = render({ text: 'Go', icon: 'locked', disabled: true });

    expect(disabledVariantsOf(button.querySelector('svg')?.parentElement)).toEqual([]);
  });

  it('is not on a loading button’s spinner', () => {
    const button = render({ text: 'Go', icon: 'locked', loading: true });

    const spinner = button.querySelector('[data-testid="loading-indicator"]');
    expect(spinner).not.toBeNull();
    expect(button.querySelector('svg')).toBeNull();
    for (const element of [spinner, spinner?.parentElement, ...(spinner?.querySelectorAll('*') ?? [])]) {
      expect(disabledVariantsOf(element)).toEqual([]);
    }
  });
});

describe('Button — while loading', () => {
  /** The text of `element` without anything hidden from assistive technology. */
  function spokenText(element: HTMLElement): string {
    const copy = element.cloneNode(true) as HTMLElement;
    for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
    return textOf(copy);
  }

  it('is named by its loading text once, with its spinner hidden from assistive technology', () => {
    const button = render({ text: 'Log out', icon: 'logout', loading: true });

    expect(button.hasAttribute('aria-label')).toBe(false);
    expect(spokenText(button)).toBe('common.loading');
    const spinner = button.querySelector('[data-testid="loading-indicator"]');
    expect(spinner).not.toBeNull();
    expect(spinner?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('Button — without a suffix', () => {
  it('renders its text alone, with no element after it', () => {
    const button = render({ text: 'Send again' });

    expect(textOf(button)).toBe('Send again');
    expect(button.querySelectorAll('span')).toHaveLength(1);
    expect(button.querySelector('.text-secondary')).toBeNull();
  });

  it('renders no suffix for an empty one', () => {
    const button = render({ text: 'Send again', suffix: '' });

    expect(button.querySelectorAll('span')).toHaveLength(1);
  });
});

describe('Button — disabled with a reason', () => {
  it('stays focusable, is announced as unavailable and is described by the reason before the caller’s description', () => {
    const button = render({
      text: 'Save',
      disabled: true,
      disabledReasonId: 'the-reason',
      'aria-describedby': 'the-note'
    });

    expect(button.tagName).toBe('BUTTON');
    expect(button.hasAttribute('disabled')).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.getAttribute('tabindex')).toBe('0');
    expect(button.getAttribute('aria-describedby')).toBe('the-reason the-note');
    button.focus();
    expect(document.activeElement).toBe(button);
  });

  it('calls onDisabledPress and neither onclick nor a form’s submission when pressed', () => {
    const onclick = vi.fn();
    const onDisabledPress = vi.fn();
    const onsubmit = vi.fn((event: Event) => event.preventDefault());
    const form = document.createElement('form');
    form.addEventListener('submit', onsubmit);
    document.body.appendChild(form);
    teardown.push(() => form.remove());
    const target = document.createElement('div');
    form.appendChild(target);
    const mounted = mount(Button as Component<never>, {
      target,
      props: {
        text: 'Save',
        type: 'submit',
        disabled: true,
        disabledReasonId: 'the-reason',
        onclick,
        onDisabledPress
      } as never
    });
    flushSync();
    teardown.push(() => unmount(mounted));

    target.querySelector('button')!.click();

    expect(onDisabledPress).toHaveBeenCalledTimes(1);
    expect(onclick).not.toHaveBeenCalled();
    expect(onsubmit).not.toHaveBeenCalled();
  });

  it('is rendered as a button with no link target where it would be a link', () => {
    const button = render({ text: 'Preview', href: '/preview', disabled: true, disabledReasonId: 'the-reason' });

    expect(button.tagName).toBe('BUTTON');
    expect(button.hasAttribute('href')).toBe(false);
    expect(button.getAttribute('aria-disabled')).toBe('true');
  });

  it('is natively disabled, with no reason, while loading', () => {
    const button = render({ text: 'Save', disabled: true, loading: true, disabledReasonId: 'the-reason' });

    expect(button.hasAttribute('disabled')).toBe(true);
    expect(button.hasAttribute('aria-disabled')).toBe(false);
    expect(button.hasAttribute('aria-describedby')).toBe(false);
  });

  it('calls onclick and is not described by the reason once enabled', () => {
    const onclick = vi.fn();
    const onDisabledPress = vi.fn();
    const button = render({ text: 'Save', disabled: false, disabledReasonId: 'the-reason', onclick, onDisabledPress });

    expect(button.hasAttribute('aria-disabled')).toBe(false);
    expect(button.hasAttribute('aria-describedby')).toBe(false);
    button.click();
    expect(onclick).toHaveBeenCalledTimes(1);
    expect(onDisabledPress).not.toHaveBeenCalled();
  });

  it('keeps a plain disabled button out of the Tab order', () => {
    const button = render({ text: 'Save', disabled: true });

    expect(button.hasAttribute('disabled')).toBe(true);
    expect(button.getAttribute('tabindex')).toBe('-1');
  });
});

describe('Button — its role per element', () => {
  it('is a link with no role attribute when it has an href', () => {
    const button = render({ text: 'Open', href: '/somewhere' });

    expect(button.tagName).toBe('A');
    expect(button.getAttribute('href')).toBe('/somewhere');
    expect(button.hasAttribute('role')).toBe(false);
  });

  it('is a button with the button role when it has no href', () => {
    const button = render({ text: 'Save' });

    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('role')).toBe('button');
  });

  it('is a disabled link, out of the Tab order and with no target, when it has an href and is disabled', () => {
    const button = render({ text: 'Open', href: '/somewhere', disabled: true });

    expect(button.tagName).toBe('A');
    expect(button.hasAttribute('href')).toBe(false);
    expect(button.getAttribute('role')).toBe('link');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.getAttribute('tabindex')).toBe('-1');
  });

  it('is a disabled link with no target when it has an href and is loading', () => {
    const button = render({ text: 'Open', href: '/somewhere', loading: true });

    expect(button.tagName).toBe('A');
    expect(button.hasAttribute('href')).toBe(false);
    expect(button.getAttribute('role')).toBe('link');
    expect(button.getAttribute('aria-disabled')).toBe('true');
  });

  it('is a button marked unavailable when it has an href and is disabled with a reason', () => {
    const button = render({ text: 'Open', href: '/somewhere', disabled: true, disabledReasonId: 'the-reason' });

    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('role')).toBe('button');
    expect(button.getAttribute('aria-disabled')).toBe('true');
  });

  it('keeps the role its caller gives it', () => {
    const button = render({ text: 'Open', href: '/somewhere', role: 'button' });

    expect(button.tagName).toBe('A');
    expect(button.getAttribute('role')).toBe('button');
  });
});

describe('Button — disabled with a tooltip reason', () => {
  /** The element the button's description starts with. */
  function reasonOf(button: HTMLElement): HTMLElement | null {
    return document.getElementById(button.getAttribute('aria-describedby')?.split(' ')[0] ?? '');
  }

  /** The DaisyUI tooltip wrapping the button, shown on hover and keyboard focus. */
  function tooltipOf(button: HTMLElement): HTMLElement | null {
    return button.parentElement?.classList.contains('tooltip') ? button.parentElement : null;
  }

  it('stays focusable, shows the reason as its tooltip and is described by a hidden copy of it', () => {
    const button = render({ text: 'Save', disabled: true, disabledReason: 'No changes to save' });

    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.hasAttribute('disabled')).toBe(false);
    expect(button.getAttribute('tabindex')).toBe('0');
    expect(tooltipOf(button)?.dataset.tip).toBe('No changes to save');
    expect(button.hasAttribute('title')).toBe(false);
    const reason = reasonOf(button);
    expect(reason?.textContent).toBe('No changes to save');
    expect(reason?.hidden).toBe(true);
  });

  it('calls onDisabledPress and not onclick when pressed', () => {
    const onclick = vi.fn();
    const onDisabledPress = vi.fn();
    const button = render({
      text: 'Save',
      disabled: true,
      disabledReason: 'No changes to save',
      onclick,
      onDisabledPress
    });

    button.click();

    expect(onclick).not.toHaveBeenCalled();
    expect(onDisabledPress).toHaveBeenCalledOnce();
  });

  it.each([
    ['center', false],
    ['end', true]
  ] as const)('stands the tooltip at the %s of the button', (tooltipAlign, atEnd) => {
    const button = render({ text: 'Save', disabled: true, disabledReason: 'No changes to save', tooltipAlign });
    expect(tooltipOf(button)?.classList.contains('tooltip-end')).toBe(atEnd);
  });

  it('has no tooltip, no reason and calls onclick once enabled', () => {
    const onclick = vi.fn();
    const button = render({ text: 'Save', disabled: false, disabledReason: 'No changes to save', onclick });

    expect(tooltipOf(button)).toBeNull();
    expect(button.hasAttribute('aria-describedby')).toBe(false);
    expect(document.body.textContent).not.toContain('No changes to save');
    button.click();
    expect(onclick).toHaveBeenCalledOnce();
  });

  it('keeps its element, and so its focus, when it is disabled and enabled again', () => {
    const props = $state({ text: 'Save', disabled: false, disabledReason: 'No changes to save' });
    const button = render(props);
    button.focus();
    props.disabled = true;
    flushSync();
    expect(tooltipOf(button)?.dataset.tip).toBe('No changes to save');
    props.disabled = false;
    flushSync();
    expect(button.isConnected).toBe(true);
    expect(document.activeElement).toBe(button);
    expect(tooltipOf(button)).toBeNull();
  });

  it('is described by the visible sentence, with no tooltip, given disabledReasonId', () => {
    const button = render({ text: 'Save', disabled: true, disabledReasonId: 'the-reason' });

    expect(button.getAttribute('aria-describedby')).toBe('the-reason');
    expect(tooltipOf(button)).toBeNull();
    expect(button.hasAttribute('title')).toBe(false);
  });
});

describe('Button — the icon and the width', () => {
  it.each([
    ['before the text', { icon: 'create' }, 'flex-row'],
    ['before the text of a button with a background', { icon: 'results', variant: 'main' }, 'flex-row'],
    ['after the text when it points forward', { icon: 'next' }, 'flex-row-reverse'],
    ['before the text when asked', { icon: 'next', iconPos: 'start' }, 'flex-row'],
    ['after the text when asked', { icon: 'create', iconPos: 'end' }, 'flex-row-reverse'],
    ['above the text when asked', { icon: 'next', iconPos: 'top' }, 'flex-col'],
    [
      'where it is by default when the variant has no place above',
      { icon: 'next', iconPos: 'top', variant: 'main' },
      'flex-row-reverse'
    ]
  ])('puts the icon %s', (_, props, expected) => {
    expect(render({ text: 'Go', ...props }).classList).toContain(expected);
  });

  it.each([
    ['as wide as its text without a background', {}, 'w-fit'],
    ['as wide as its text and icon without a background', { icon: 'create', variant: 'secondary' }, 'w-fit'],
    ['as wide as its container with the icon on top', { icon: 'create', iconPos: 'top' }, 'w-full'],
    ['as wide as its container with a background', { variant: 'main' }, 'w-full']
  ])('is %s', (_, props, expected) => {
    expect(render({ text: 'Go', ...props }).classList).toContain(expected);
  });
});
