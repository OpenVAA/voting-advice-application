/**
 * `Markdown` renders a content text through `renderMarkdown` into a `div`, passing its attributes through.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { Markdown } from './index';

let teardown: (() => void) | undefined;

afterEach(() => {
  teardown?.();
  teardown = undefined;
});

function render(props: Record<string, unknown>): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(Markdown, { target, props });
  flushSync();
  teardown = () => {
    void unmount(component);
    target.remove();
  };
  return target;
}

describe('Markdown', () => {
  it('renders the text as HTML in a div with the given class and test id', () => {
    const target = render({ text: 'Hello **world**', class: 'text-center', 'data-testid': 'content' });
    const div = target.querySelector('div[data-testid="content"]');
    expect(div?.classList.contains('text-center')).toBe(true);
    expect(div?.querySelector('strong')?.textContent).toBe('world');
  });

  it('renders an empty div for a missing text', () => {
    const target = render({ 'data-testid': 'content' });
    expect(target.querySelector('div[data-testid="content"]')?.innerHTML.trim()).toBe('');
  });

  it('has no axe violations', async () => {
    const target = render({ text: '## Title\n\nA [link](https://example.org) and a list:\n\n- one\n- two' });
    await expectNoAxeViolations(target);
  });
});
