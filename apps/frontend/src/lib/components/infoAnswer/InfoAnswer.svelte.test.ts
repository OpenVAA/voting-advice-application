/**
 * `InfoAnswer` rendering an answer to a link-list question.
 *
 * Each item of the answer is its own link, with the item's checked URL as its `href` and the URL's domain label as its text. An item that is not an http(s) URL with a domain renders nothing and leaves the other items in place, and no item can add markup or an event-handler attribute to the output.
 *
 * The component is mounted for real with a real `MultipleTextQuestion`, so the question's own `formatAnswer` maps the items, and the real `checkUrl` and `sanitizeHtml` run on them. A message is its key.
 */

import { DataRoot, MultipleTextQuestion } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkUrl, getLinkText } from '#lib/utils/links.ts';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key })
}));

const { default: InfoAnswer } = await import('./InfoAnswer.svelte');

const question = new MultipleTextQuestion({
  root: new DataRoot(),
  data: { id: 'links', type: 'multipleText', subtype: 'linkList', name: 'Links', categoryId: 'category' }
});

let cleanup: (() => void) | undefined;

afterEach(() => {
  cleanup?.();
  cleanup = undefined;
});

/** Mount `InfoAnswer` with the given link-list items and return its target. */
function render(value: Array<string>): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const component = mount(InfoAnswer, { target, props: { question, answer: { value } } });
  flushSync();
  cleanup = () => {
    unmount(component);
    target.remove();
  };
  return target;
}

/** The `href` attributes of the rendered anchors, in order. */
function hrefs(target: HTMLElement): Array<string | null> {
  return [...target.querySelectorAll('a')].map((a) => a.getAttribute('href'));
}

describe('InfoAnswer with a link-list answer', () => {
  it('renders one link per item, each with its own href and text', () => {
    const items = ['https://www.alpha.example', 'https://beta.example.org/path'];
    const target = render(items);
    const anchors = [...target.querySelectorAll('a')];
    expect(anchors).toHaveLength(2);
    expect(hrefs(target)).toEqual(items.map((item) => checkUrl(item)));
    expect(anchors.map((a) => a.textContent?.trim())).toEqual(items.map((item) => getLinkText(checkUrl(item)!)));
    expect(anchors[0].textContent?.trim()).not.toBe(anchors[1].textContent?.trim());
  });

  it('renders the single link of a one-link answer', () => {
    const target = render(['https://alpha.example']);
    expect(hrefs(target)).toEqual([checkUrl('https://alpha.example')]);
  });

  it('renders no link for an invalid item and keeps the valid ones', () => {
    const target = render(['https://alpha.example', 'javascript:alert(1)', 'not a url', 'https://beta.example']);
    expect(hrefs(target)).toEqual([checkUrl('https://alpha.example'), checkUrl('https://beta.example')]);
    expect(hrefs(target).some((href) => href?.startsWith('javascript:'))).toBe(false);
  });

  it('lets no item add an event-handler attribute', () => {
    const target = render(['https://alpha.example/"onmouseover="alert(1)', 'https://beta.example']);
    expect(target.querySelectorAll('[onmouseover]')).toHaveLength(0);
    expect(hrefs(target).some((href) => href?.startsWith('javascript:'))).toBe(false);
  });
});
