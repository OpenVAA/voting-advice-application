/**
 * `PosterImage` leaves the choice of variant to the browser: the dark poster is a `<source>` for the dark colour scheme. The `<img>` carries the given alt, and is decorative without one.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import PosterImage from './PosterImage.svelte';

let teardown: (() => void) | undefined;

afterEach(() => {
  teardown?.();
  teardown = undefined;
});

function render(props: { src: string; srcDark?: string; alt?: string }): HTMLElement {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(PosterImage, { target, props });
  flushSync();
  teardown = () => {
    void unmount(component);
    target.remove();
  };
  return target;
}

describe('PosterImage', () => {
  it('offers the dark poster as a source for the dark colour scheme', () => {
    const target = render({ src: '/light.png', srcDark: '/dark.png' });
    const source = target.querySelector('picture > source');
    expect(source?.getAttribute('media')).toBe('(prefers-color-scheme: dark)');
    expect(source?.getAttribute('srcset')).toBe('/dark.png');
    expect(target.querySelector('picture > img')?.getAttribute('src')).toBe('/light.png');
  });

  it('shows the one poster in both schemes when no dark one is given', () => {
    const target = render({ src: '/light.png' });
    expect(target.querySelector('source')).toBeNull();
    expect(target.querySelector('img')?.getAttribute('src')).toBe('/light.png');
  });

  it('is decorative without an alt', () => {
    const target = render({ src: '/light.png' });
    expect(target.querySelector('img')?.getAttribute('alt')).toBe('');
  });

  it('is decorative with an empty alt', () => {
    const target = render({ src: '/light.png', alt: '' });
    expect(target.querySelector('img')?.getAttribute('alt')).toBe('');
  });

  it('carries the given alt', () => {
    const target = render({ src: '/light.png', alt: 'Poster' });
    expect(target.querySelector('img[alt="Poster"]')).not.toBeNull();
  });
});
