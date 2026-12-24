import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import TextDivider from './TextDivider.svelte';

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

describe('TextDivider', () => {
  it('shows its text between the lines in the divider style, with the caller’s class and attributes', () => {
    target = document.createElement('div');
    document.body.appendChild(target);
    component = mount(TextDivider, { target, props: { text: 'or', class: 'mt-lg', 'data-testid': 'custom' } });
    flushSync();

    const divider = target.firstElementChild as HTMLElement;
    expect(divider.textContent).toBe('or');
    expect(divider.classList).toContain('divider');
    expect(divider.classList).toContain('mt-lg');
    expect(divider.getAttribute('data-testid')).toBe('custom');
  });

  it.each([
    ['a small vertical margin by default', undefined, 'my-sm'],
    ['the caller’s vertical margin in its place', 'my-16', 'my-16']
  ])('has %s', (_case, className, expected) => {
    target = document.body.appendChild(document.createElement('div'));
    component = mount(TextDivider, { target, props: { text: 'or', class: className } });
    flushSync();

    const margins = [...target.firstElementChild!.classList].filter((name) => name.startsWith('my-'));
    expect(margins).toEqual([expected]);
  });
});
