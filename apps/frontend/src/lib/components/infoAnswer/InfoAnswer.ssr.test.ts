// @vitest-environment node

/**
 * `InfoAnswer` rendered on the server with an answer to a link-list question.
 *
 * The rendered body holds one link per valid item, with the item's checked URL as its `href` and the URL's domain label as its text. An invalid item renders nothing and leaves the others in place, and no item can add markup or an event-handler attribute to the output.
 */

import { DataRoot, MultipleTextQuestion } from '@openvaa/data';
import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { checkUrl } from '#lib/utils/links.ts';
import { getLinkText } from '#lib/utils/linkText.ts';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({ t: (key: string) => key })
}));

const { default: InfoAnswer } = await import('./InfoAnswer.svelte');

const question = new MultipleTextQuestion({
  root: new DataRoot(),
  data: { id: 'links', type: 'multipleText', subtype: 'linkList', name: 'Links', categoryId: 'category' }
});

/** The opening `<a …>` tags of the server-rendered body, in order. */
function anchorTags(body: string): Array<string> {
  return body.match(/<a\s[^>]*>/g) ?? [];
}

/** The `href` of each anchor in the server-rendered body, in order. */
function hrefs(body: string): Array<string | undefined> {
  return anchorTags(body).map((tag) => tag.match(/href="([^"]*)"/)?.[1]);
}

/** The text of each anchor in the server-rendered body, in order. */
function texts(body: string): Array<string> {
  return [...body.matchAll(/<a\s[^>]*>([\s\S]*?)<\/a>/g)].map((match) => match[1].trim());
}

/** Render `InfoAnswer` on the server with the given link-list items and return its body. */
function renderLinks(items: Array<string>): string {
  return render(InfoAnswer, { props: { question, answer: { value: items } } }).body;
}

describe('InfoAnswer rendered on the server with a link-list answer', () => {
  it('renders one link per item, each with its checked href and its link text', () => {
    const items = ['https://www.alpha.example', 'https://beta.example.org/path'];
    const body = renderLinks(items);
    expect(hrefs(body)).toEqual(items.map((item) => checkUrl(item)));
    expect(texts(body)).toEqual(items.map((item) => getLinkText(checkUrl(item)!)));
  });

  it('renders no link for an invalid item and keeps the valid ones', () => {
    const body = renderLinks(['https://alpha.example', 'javascript:alert(1)', 'not a url', 'https://beta.example']);
    expect(hrefs(body)).toEqual([checkUrl('https://alpha.example'), checkUrl('https://beta.example')]);
    expect(body).not.toContain('javascript:');
  });

  it('lets no item add markup or an event-handler attribute', () => {
    const body = renderLinks(['https://alpha.example/"onmouseover="alert(1)', 'https://beta.example/<img src=x>']);
    expect(anchorTags(body)).toHaveLength(2);
    expect(anchorTags(body).some((tag) => /\sonmouseover=/.test(tag))).toBe(false);
    expect(body).not.toMatch(/<img/);
  });
});
