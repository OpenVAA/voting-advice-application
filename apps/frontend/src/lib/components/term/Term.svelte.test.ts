/**
 * `Term.svelte` shows its definition popup while the term is hovered, and keeps it while the pointer moves from the trigger onto the popup (WCAG 2.1 SC 1.4.13, hoverable). An Escape hides it and closes nothing else.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import Term from './Term.svelte';
import type { TermProps } from './Term.type';

const children = createRawSnippet(() => ({ render: () => '<span>Likert</span>' }));

let component: ReturnType<typeof mount> | undefined;
let target: HTMLElement;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(props: Partial<TermProps> = {}): HTMLElement {
  target = document.body.appendChild(document.createElement('div'));
  component = mount(Term, {
    target,
    props: { definition: 'An ordered rating scale', children, ...props } as TermProps
  });
  flushSync();
  return target;
}

function dispatch(element: Element, type: 'mouseenter' | 'mouseleave'): void {
  element.dispatchEvent(new MouseEvent(type));
  flushSync();
}

/** A press of the trigger with the events a browser sends for it: a tap hovers and focuses the term only after `pointerdown`. */
function press(root: HTMLElement, pointer: 'mouse' | 'touch'): void {
  const trigger = root.querySelector('button')!;
  trigger.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  if (pointer === 'touch') dispatch(root.firstElementChild!, 'mouseenter');
  trigger.focus();
  trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
  flushSync();
}

function popupOf(root: HTMLElement): HTMLElement | null {
  return root.querySelector<HTMLElement>('[role="tooltip"]');
}

describe('Term — content on hover', () => {
  it('keeps the definition while the pointer moves from the trigger onto the popup', () => {
    const root = render();
    const wrapper = root.firstElementChild!;
    const trigger = root.querySelector('button')!;

    dispatch(wrapper, 'mouseenter');
    const popup = popupOf(root);
    expect(popup, 'hovering the term shows the definition').not.toBeNull();
    expect(popup!.classList.contains('pointer-events-none'), 'the popup can be hovered').toBe(false);
    expect(wrapper.contains(popup), 'the popup lies inside the hovered wrapper').toBe(true);

    // The pointer leaves the trigger for the popup: the trigger's own mouseleave fires, the wrapper's does not.
    dispatch(trigger, 'mouseleave');
    dispatch(popup!, 'mouseenter');
    expect(popupOf(root), 'the definition stays while the pointer is over it').not.toBeNull();
    expect(trigger.getAttribute('aria-describedby')).toBe(popupOf(root)!.id);
  });

  it('hides the definition once the pointer leaves the term and its popup', () => {
    const root = render();
    const wrapper = root.firstElementChild!;

    dispatch(wrapper, 'mouseenter');
    expect(popupOf(root)).not.toBeNull();
    dispatch(wrapper, 'mouseleave');
    expect(popupOf(root)).toBeNull();
  });

  it('shows the definition at the first tap and hides it at the next', () => {
    const root = render();
    press(root, 'touch');
    expect(popupOf(root)).not.toBeNull();
    press(root, 'touch');
    expect(popupOf(root)).toBeNull();
  });

  it('hides a hovered definition at a click', () => {
    const root = render();
    dispatch(root.firstElementChild!, 'mouseenter');
    press(root, 'mouse');
    expect(popupOf(root)).toBeNull();
  });

  it('keeps the definition inside an ancestor that clips it', () => {
    const root = render({ forceShow: true });
    root.style.overflowX = 'hidden';
    root.getBoundingClientRect = () => ({ left: 700, right: 1000 }) as DOMRect;
    root.firstElementChild!.getBoundingClientRect = () => ({ left: 720, width: 60 }) as DOMRect;
    popupOf(root)!.getBoundingClientRect = () => ({ width: 200 }) as DOMRect;
    window.dispatchEvent(new Event('resize'));
    flushSync();
    // Centred on the term it would start at 650, 70 short of the ancestor's edge and its 20 of padding.
    expect(popupOf(root)!.style.transform).toContain('+ 70px');
  });

  it('bridges the gap on the side of the popup that faces the trigger', () => {
    const below = render();
    dispatch(below.firstElementChild!, 'mouseenter');
    expect(popupOf(below)!.classList.contains('before:bottom-full')).toBe(true);
    unmount(component!);
    target.remove();

    const above = render({ position: 'top' });
    dispatch(above.firstElementChild!, 'mouseenter');
    expect(popupOf(above)!.classList.contains('before:top-full')).toBe(true);
  });
});

describe('Term — Escape', () => {
  /** Dispatch Escape on the body, as the browser does when nothing is focused, and return the event. */
  function escapeOnBody(): KeyboardEvent {
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.body.dispatchEvent(event);
    flushSync();
    return event;
  }

  it('hides the definition and takes the key, and leaves the next one alone', () => {
    const root = render();
    dispatch(root.firstElementChild!, 'mouseenter');

    expect(escapeOnBody().defaultPrevented).toBe(true);
    expect(popupOf(root)).toBeNull();
    expect(escapeOnBody().defaultPrevented).toBe(false);
  });

  it('leaves the key alone while the definition is only forced open', () => {
    const root = render({ forceShow: true });

    expect(escapeOnBody().defaultPrevented).toBe(false);
    expect(popupOf(root)).not.toBeNull();
  });
});
