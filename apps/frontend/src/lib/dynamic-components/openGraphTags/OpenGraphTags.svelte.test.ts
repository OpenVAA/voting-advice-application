// @vitest-environment node
/**
 * `OpenGraphTags`, rendered on the server against a fake app context and page, for the link-preview tags it puts in the page head: the share texts, the chosen image made absolute with its alt, the bare localized front page as the URL, the locale and the site name, the shipped image's size when no image is stored, and attribute values that stay literal text.
 *
 * Messages are their keys, except where a case sets its own text.
 */

import { render } from 'svelte/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Image } from '@openvaa/data';

const { box, context } = vi.hoisted(() => {
  const box = {
    shareImage: undefined as Image | undefined,
    poster: undefined as Image | undefined,
    texts: {} as Record<string, string>
  };
  const context = {
    t: (key: string) => box.texts[key] ?? key,
    locale: 'fi',
    getRoute: {
      current: (route: string) => (route === 'Home' ? '/fi' : `/fi/${route}`)
    },
    appCustomization: {
      get current() {
        return { shareImage: box.shareImage, poster: box.poster };
      }
    }
  };
  return { box, context };
});

vi.mock('#lib/contexts/app/index.ts', () => ({ getAppContext: () => context }));
vi.mock('$app/state', () => ({
  page: { url: new URL('https://vaa.example.org/fi/results/candidate?answers=secret#x') }
}));

const { OpenGraphTags } = await import('./index');

/** Decodes the HTML entities Svelte writes into attribute values. */
function decode(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** The decoded `content` of every `<meta>` of `head` whose `attribute` is `name`. */
function metas(head: string, attribute: 'property' | 'name', name: string): Array<string> {
  return [...head.matchAll(/<meta\b(?:[^">]|"[^"]*")*>/g)]
    .map((match) => match[0])
    .filter((tag) => tag.includes(`${attribute}="${name}"`))
    .map((tag) => decode(/content="([^"]*)"/.exec(tag)?.[1] ?? ''));
}

/** The one `content` of the `<meta>` named `name`; fails on none or several. */
function meta(head: string, attribute: 'property' | 'name', name: string): string {
  const found = metas(head, attribute, name);
  expect(found, `${attribute}="${name}"`).toHaveLength(1);
  return found[0];
}

function renderHead(): string {
  return render(OpenGraphTags).head;
}

beforeEach(() => {
  box.shareImage = undefined;
  box.poster = undefined;
  box.texts = {
    'dynamic.share.title': 'Löydä ehdokkaasi',
    'dynamic.share.description': 'Vertaa mielipiteitäsi.',
    'dynamic.appName': 'Vaalikone'
  };
});

describe('OpenGraphTags', () => {
  it('describes the project with its share texts, its share image and its front page', () => {
    box.shareImage = { url: 'https://storage.example.org/p/share.png', alt: 'Share alt' };
    box.poster = { url: 'https://storage.example.org/p/poster.png', alt: 'Poster alt' };
    const head = renderHead();
    expect(meta(head, 'property', 'og:type')).toBe('website');
    expect(meta(head, 'property', 'og:site_name')).toBe('Vaalikone');
    expect(meta(head, 'property', 'og:title')).toBe('Löydä ehdokkaasi');
    expect(meta(head, 'property', 'og:description')).toBe('Vertaa mielipiteitäsi.');
    expect(meta(head, 'name', 'description')).toBe('Vertaa mielipiteitäsi.');
    expect(meta(head, 'property', 'og:url')).toBe('https://vaa.example.org/fi');
    expect(meta(head, 'property', 'og:image')).toBe('https://storage.example.org/p/share.png');
    expect(meta(head, 'property', 'og:image:alt')).toBe('Share alt');
    expect(meta(head, 'property', 'og:locale')).toBe('fi');
    expect(meta(head, 'name', 'twitter:card')).toBe('summary_large_image');
    expect(meta(head, 'name', 'twitter:title')).toBe('Löydä ehdokkaasi');
    expect(meta(head, 'name', 'twitter:description')).toBe('Vertaa mielipiteitäsi.');
    expect(metas(head, 'property', 'og:image:width')).toEqual([]);
    expect(metas(head, 'property', 'og:image:height')).toEqual([]);
  });

  it('never carries the current URL, its answers or its selections', () => {
    const head = renderHead();
    expect(head).not.toContain('secret');
    expect(head).not.toContain('results');
  });

  it('falls back to the shipped image, made absolute, with its size', () => {
    const head = renderHead();
    expect(meta(head, 'property', 'og:image')).toBe('https://vaa.example.org/images/share-default.png');
    expect(meta(head, 'property', 'og:image:width')).toBe('1200');
    expect(meta(head, 'property', 'og:image:height')).toBe('630');
    expect(metas(head, 'property', 'og:image:alt')).toEqual([]);
  });

  it('uses the voter poster and its alt when no share image is stored', () => {
    box.poster = { url: 'https://storage.example.org/p/poster.jpg', alt: 'Poster alt' };
    const head = renderHead();
    expect(meta(head, 'property', 'og:image')).toBe('https://storage.example.org/p/poster.jpg');
    expect(meta(head, 'property', 'og:image:alt')).toBe('Poster alt');
  });

  it('keeps a title with markup as literal attribute text', () => {
    box.texts['dynamic.share.title'] = '"<script>alert(1)</script>';
    const head = renderHead();
    expect(head).not.toContain('<script>');
    expect(meta(head, 'property', 'og:title')).toBe('"<script>alert(1)</script>');
    expect(meta(head, 'name', 'twitter:title')).toBe('"<script>alert(1)</script>');
  });
});
