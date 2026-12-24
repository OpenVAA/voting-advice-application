/**
 * `InfoAnswer` rendering an answer to a link-list question, and an answer to a ranking question.
 *
 * Each item of the answer is its own link, with the item's checked URL as its `href` and the URL's domain label as its text. An item that is not an http(s) URL with a domain renders nothing and leaves the other items in place, and no item can add markup or an event-handler attribute to the output.
 *
 * A ranking renders as an ordered list with its unranked choices, or, in the tag format, as one tag per ranked choice in rank order. Ids no longer among the choices are dropped, and no choice label can add markup to the tags.
 *
 * The component is mounted for real with a real `MultipleTextQuestion` and `PreferenceOrderQuestion`, so the question's own `formatAnswer` maps the items, and the real `checkUrl` and `sanitizeHtml` run on them. A message is its key.
 */

import { DataRoot, MultipleTextQuestion, PreferenceOrderQuestion, QUESTION_TYPE } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import { checkUrl } from '#lib/utils/links.ts';
import { getLinkText } from '#lib/utils/linkText.ts';
import type { AnyQuestionVariant } from '@openvaa/data';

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

/** Mount `InfoAnswer` with the given link-list items, or an answer to another question, and return its target. */
function render(
  value: unknown,
  { forQuestion = question, format }: { forQuestion?: AnyQuestionVariant; format?: 'default' | 'tag' } = {}
): HTMLElement {
  const target = document.createElement('div');
  document.body.appendChild(target);
  const answer = value === undefined ? undefined : { value };
  const component = mount(InfoAnswer, { target, props: { question: forQuestion, answer, format } });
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
    expect(target.querySelectorAll('a')).toHaveLength(2);
    expect(target.querySelectorAll('[onmouseover]')).toHaveLength(0);
    expect(hrefs(target).some((href) => href?.startsWith('javascript:'))).toBe(false);
  });

  it('has no axe violation', async () => {
    const target = render([
      'https://www.alpha.example',
      'https://news.bbc.co.uk',
      'not a url',
      'https://beta.example.org'
    ]);
    await expectNoAxeViolations(target);
  });
});

/** A ranking question whose choices are labelled with `labels`, `a`, `b`, … in order. */
function rankingQuestion(labels: Array<string>, customData?: object): PreferenceOrderQuestion {
  return new PreferenceOrderQuestion({
    root: new DataRoot(),
    data: {
      id: 'ranking',
      type: QUESTION_TYPE.PreferenceOrder,
      name: 'Ranking',
      categoryId: 'category',
      choices: labels.map((label, i) => ({ id: String.fromCharCode(97 + i), label })),
      customData
    }
  });
}

describe('InfoAnswer with a ranking answer', () => {
  const ranking = rankingQuestion(['A', 'B', 'C', 'D']);

  function tags(target: HTMLElement): Array<string | undefined> {
    return [...target.querySelectorAll('.tag')].map((tag) => tag.textContent?.trim());
  }

  it('renders the ranking as an ordered list with its unranked choices', () => {
    const target = render(['c', 'a'], { forQuestion: ranking });
    const list = target.querySelector('[data-testid="ranking-display"]');
    expect(list?.tagName).toBe('OL');
    expect(
      [...list!.querySelectorAll('[data-testid="ranking-display-label"]')].map((label) => label.textContent?.trim())
    ).toEqual(['C', 'A']);
    expect(target.querySelector('[data-testid="ranking-display-unranked"]')).not.toBeNull();
  });

  it('shows the question’s range labels around the list, and none on the tags', () => {
    const labelled = rankingQuestion(['A', 'B'], { rangeLabels: { top: 'Most important', bottom: 'Least important' } });
    const target = render(['b', 'a'], { forQuestion: labelled });
    expect(target.querySelector('[data-testid="ranking-display-range-top"]')?.textContent?.trim()).toBe(
      'Most important'
    );
    expect(target.querySelector('[data-testid="ranking-display-range-bottom"]')?.textContent?.trim()).toBe(
      'Least important'
    );
    cleanup?.();
    const tagged = render(['b', 'a'], { forQuestion: labelled, format: 'tag' });
    expect(tagged.textContent).not.toContain('Most important');
  });

  it('renders one tag per ranked choice, in rank order and without the unranked ones, in the tag format', () => {
    const target = render(['c', 'a'], { forQuestion: ranking, format: 'tag' });
    expect(tags(target)).toEqual(['C', 'A']);
    expect(target.querySelector('[data-testid="ranking-display"]')).toBeNull();
  });

  it('drops ids that are no longer among the choices', () => {
    expect(tags(render(['gone', 'b'], { forQuestion: ranking, format: 'tag' }))).toEqual(['B']);
    cleanup?.();
    const target = render(['gone', 'b'], { forQuestion: ranking });
    expect(
      [...target.querySelectorAll('[data-testid="ranking-display-label"]')].map((label) => label.textContent?.trim())
    ).toEqual(['B']);
  });

  it('renders the missing-answer text for a missing ranking or one of no current choice', () => {
    for (const value of [undefined, ['gone']]) {
      for (const format of ['default', 'tag'] as const) {
        const target = render(value, { forQuestion: ranking, format });
        expect(target.textContent?.trim()).toBe(ranking.formatAnswer());
        expect(target.querySelector('[data-testid="ranking-display"]')).toBeNull();
        cleanup?.();
        cleanup = undefined;
      }
    }
  });

  it('lets no choice label add markup to the tags', () => {
    const hostile = rankingQuestion(['<img src=x onerror=alert(1)>', 'B']);
    const target = render(['a', 'b'], { forQuestion: hostile, format: 'tag' });
    expect(target.querySelectorAll('img')).toHaveLength(0);
    expect(target.querySelectorAll('[onerror]')).toHaveLength(0);
    expect(tags(target)).toEqual(['<img src=x onerror=alert(1)>', 'B']);
  });
});
