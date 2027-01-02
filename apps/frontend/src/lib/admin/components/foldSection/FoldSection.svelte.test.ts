import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { FoldSection } from './index';

let component: ReturnType<typeof mount> | undefined;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  document.body.replaceChildren();
});

function render(open: boolean, onToggle = vi.fn()) {
  component = mount(FoldSection, {
    target: document.body,
    props: {
      title: 'Matching',
      summary: 'How voters are matched',
      open,
      onToggle,
      headingId: 'group-matching',
      testId: 'group',
      children: createRawSnippet(() => ({ render: () => '<p data-testid="contents">Settings</p>' }))
    }
  });
  flushSync();
  return onToggle;
}

function button(): HTMLButtonElement {
  return document.querySelector<HTMLButtonElement>('[data-testid="group-toggle"]')!;
}

describe('FoldSection', () => {
  it('shows the summary and no contents while folded, and asks to be opened', async () => {
    const onToggle = render(false);
    expect(button().getAttribute('aria-expanded')).toBe('false');
    expect(button().hasAttribute('aria-controls')).toBe(false);
    expect(button().textContent).toContain('How voters are matched');
    expect(document.querySelector('[data-testid="contents"]')).toBeNull();
    button().click();
    expect(onToggle).toHaveBeenCalledExactlyOnceWith(true);
    await expectNoAxeViolations(document.body);
  });

  it('shows the contents its button controls while open, without the summary', async () => {
    const onToggle = render(true);
    const contents = document.querySelector('[data-testid="contents"]')!;
    expect(button().getAttribute('aria-controls')).toBe(contents.parentElement!.id);
    expect(button().textContent).not.toContain('How voters are matched');
    expect(document.querySelector('section')!.getAttribute('aria-labelledby')).toBe('group-matching');
    button().click();
    expect(onToggle).toHaveBeenCalledExactlyOnceWith(false);
    await expectNoAxeViolations(document.body);
  });
});
