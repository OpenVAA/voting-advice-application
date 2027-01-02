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
  // The accessors of `props` are kept, so that a test can hold them in state.
  const all = Object.defineProperties({ title: 'Expander title', children }, Object.getOwnPropertyDescriptors(props));
  component = mount(Expander, { target, props: all as ExpanderProps });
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

  it('keeps its own state when defaultExpanded changes after the mount', () => {
    const props = $state({ defaultExpanded: false });
    const button = toggleOf(
      render({
        get defaultExpanded() {
          return props.defaultExpanded;
        }
      })
    );
    props.defaultExpanded = true;
    flushSync();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    click(button);
    props.defaultExpanded = false;
    flushSync();
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });

  it('follows and writes a bound expanded', () => {
    const state = $state({ expanded: true });
    const button = toggleOf(
      render({
        get expanded() {
          return state.expanded;
        },
        set expanded(next) {
          state.expanded = next!;
        }
      })
    );
    expect(button.getAttribute('aria-expanded')).toBe('true');
    click(button);
    expect(state.expanded).toBe(false);
    state.expanded = true;
    flushSync();
    expect(button.getAttribute('aria-expanded')).toBe('true');
  });

  it('wraps the button in a heading of the level given, and in none without one', () => {
    const button = toggleOf(render({ headingLevel: 3, buttonProps: { id: 'toggle' } }));
    expect(button.parentElement!.tagName).toBe('H3');
    expect(button.id).toBe('toggle');
    unmount(component!);
    expect(toggleOf(render({})).closest('h1, h2, h3, h4, h5, h6')).toBeNull();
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
});
