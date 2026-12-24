/**
 * `CueText` mounted for real. Assertions are on the DOM.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { parseCueText } from './captions/cueText';
import type { Component } from 'svelte';
import type { CueNode } from './captions/cue.type';

const { default: CueText } = await import('./CueText.svelte');

let teardown: Array<() => void> = [];

afterEach(() => {
  for (const fn of teardown.reverse()) fn();
  teardown = [];
});

/** Mount `CueText` with the given nodes and return its target. */
function render(nodes: ReadonlyArray<CueNode>): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const mounted = mount(CueText as Component<never>, { target, props: { nodes } as never });
  flushSync();
  teardown.push(() => {
    unmount(mounted);
    target.remove();
  });
  return target;
}

describe('CueText', () => {
  it('renders the italic, bold and underline nodes as those elements', () => {
    const target = render(parseCueText('<i>a</i> <b>b</b> <u>c</u>'));
    expect(target.querySelectorAll('i')).toHaveLength(1);
    expect(target.querySelectorAll('b')).toHaveLength(1);
    expect(target.querySelectorAll('u')).toHaveLength(1);
    expect(target.querySelector('i')!.textContent).toBe('a');
    expect(target.querySelector('b')!.textContent).toBe('b');
    expect(target.querySelector('u')!.textContent).toBe('c');
    expect(target.textContent).toBe('a b c');
  });

  it('renders a hostile cue as visible text and adds no other element', () => {
    const payload = '<img src=x onerror=alert(1)><script>x</script>';
    const target = render(parseCueText(payload));
    expect(target.textContent).toBe(payload);
    expect(target.querySelector('img, script')).toBeNull();
    expect(target.querySelectorAll('*')).toHaveLength(0);
  });

  it('keeps the newline of a text node', () => {
    const target = render([{ type: 'text', text: 'first\nsecond' }]);
    expect(target.textContent).toBe('first\nsecond');
  });

  it('renders nested elements', () => {
    const target = render([{ type: 'i', children: [{ type: 'b', children: [{ type: 'text', text: 'deep' }] }] }]);
    expect(target.querySelector('i > b')!.textContent).toBe('deep');
  });
});
