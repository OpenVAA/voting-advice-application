/**
 * `Expander.svelte` follows the WAI-ARIA disclosure pattern: a native `<button type="button">` named by the title, whose `aria-expanded` mirrors the state and whose `aria-controls` names the content region while it is rendered. The content is absent while collapsed. Enter and Space are native to the button and are proven in the browser suite.
 */

import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Expander from './Expander.svelte';
import type { ExpanderProps } from './Expander.type';

const children = createRawSnippet(() => ({ render: () => '<p data-child>Body text</p>' }));

let component: ReturnType<typeof mount> | undefined;
let target: HTMLElement;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(props: Partial<ExpanderProps>, host?: HTMLElement): HTMLElement {
  target = host ?? document.body.appendChild(document.createElement('div'));
  if (host) document.body.appendChild(host);
  component = mount(Expander, { target, props: { title: 'Expander title', children, ...props } as ExpanderProps });
  flushSync();
  return target;
}

function toggleOf(root: HTMLElement): HTMLButtonElement {
  const button = root.querySelector<HTMLButtonElement>('button');
  expect(button, 'the expander renders a toggle button').not.toBeNull();
  return button!;
}

function click(button: HTMLButtonElement): void {
  button.click();
  flushSync();
}

describe('Expander — disclosure pattern', () => {
  it('renders a native button of type button named by the title', () => {
    const button = toggleOf(render({}));
    expect(button.getAttribute('type')).toBe('button');
    expect(button.textContent).toContain('Expander title');
  });

  it('reflects the state in aria-expanded and controls the rendered content while expanded', () => {
    const root = render({});
    const button = toggleOf(root);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(root.querySelector('[data-child]')).toBeNull();

    click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    const controlsId = button.getAttribute('aria-controls');
    expect(controlsId).toBeTruthy();
    const region = document.getElementById(controlsId!);
    expect(region).not.toBeNull();
    expect(region!.querySelector('[data-child]')).not.toBeNull();

    click(button);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.getElementById(controlsId!)).toBeNull();
  });

  it('names no controlled element while collapsed', () => {
    const button = toggleOf(render({}));
    expect(button.hasAttribute('aria-controls')).toBe(false);
  });

  it('renders expanded with its content when defaultExpanded is set', () => {
    const root = render({ defaultExpanded: true });
    expect(toggleOf(root).getAttribute('aria-expanded')).toBe('true');
    expect(root.querySelector('[data-child]')).not.toBeNull();
  });

  it('calls onExpand and onCollapse once per corresponding toggle', () => {
    const onExpand = vi.fn();
    const onCollapse = vi.fn();
    const button = toggleOf(render({ onExpand, onCollapse }));

    click(button);
    expect(onExpand).toHaveBeenCalledTimes(1);
    expect(onCollapse).not.toHaveBeenCalled();

    click(button);
    expect(onExpand).toHaveBeenCalledTimes(1);
    expect(onCollapse).toHaveBeenCalledTimes(1);
  });

  it('does not submit a surrounding form', () => {
    const form = document.createElement('form');
    const onSubmit = vi.fn((event: Event) => event.preventDefault());
    form.addEventListener('submit', onSubmit);
    const button = toggleOf(render({}, form));

    click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('renders a title given as a snippet inside the button', () => {
    const title = createRawSnippet(() => ({ render: () => '<span data-title-snippet>Snippet title</span>' }));
    const button = toggleOf(render({ title }));
    expect(button.querySelector('[data-title-snippet]')).not.toBeNull();
    expect(button.textContent).toContain('Snippet title');
  });

  it('keeps caller attributes and classes on the wrapper alone', () => {
    const root = render({
      'data-testid': 'my-expander',
      class: 'edgetoedge-x',
      defaultExpanded: true
    } as Partial<ExpanderProps>);
    const wrapper = root.querySelector<HTMLElement>('[data-testid="my-expander"]');
    expect(wrapper).not.toBeNull();
    expect(wrapper!.classList.contains('edgetoedge-x')).toBe(true);
    const button = toggleOf(root);
    expect(button.hasAttribute('data-testid')).toBe(false);
    expect(wrapper!.contains(button)).toBe(true);
    const region = document.getElementById(button.getAttribute('aria-controls')!)!;
    for (const element of [button, region]) {
      expect(element.classList.contains('edgetoedge-x')).toBe(false);
    }
  });

  it('takes no edgeToEdge prop', () => {
    const root = render({ edgeToEdge: true, defaultExpanded: true } as Partial<ExpanderProps>);
    expect(root.querySelector('.edgetoedge-x')).toBeNull();
  });

  it('renders no checkbox', () => {
    const root = render({ defaultExpanded: true });
    expect(root.querySelector('input[type="checkbox"]')).toBeNull();
  });
});
