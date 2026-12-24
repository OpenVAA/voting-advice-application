/**
 * `Image` leaves the choice of variant to the browser: the dark file is a `<source>` for the dark colour scheme beside the light `<img>`, in the requested format when it is available, and there is no `<source>` when both schemes show the same file. The alt is the given one or else the image object's.
 */

import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import Image from './Image.svelte';
import type { ImageProps } from './Image.type';

let teardown: (() => void) | undefined;

afterEach(() => {
  teardown?.();
  teardown = undefined;
});

function render(props: ImageProps): { img: HTMLImageElement; source: Element | null } {
  const target = document.body.appendChild(document.createElement('div'));
  const component = mount(Image, { target, props });
  flushSync();
  teardown = () => {
    void unmount(component);
    target.remove();
  };
  return { img: target.querySelector('picture > img')!, source: target.querySelector('picture > source') };
}

describe('Image', () => {
  it('offers the dark file as a source for the dark colour scheme', () => {
    const { img, source } = render({ image: { url: '/light.png', urlDark: '/dark.png' } });
    expect(img.getAttribute('src')).toBe('/light.png');
    expect(source?.getAttribute('media')).toBe('(prefers-color-scheme: dark)');
    expect(source?.getAttribute('srcset')).toBe('/dark.png');
  });

  it('offers no source when there is no dark file', () => {
    const { img, source } = render({ image: { url: '/light.png' } });
    expect(img.getAttribute('src')).toBe('/light.png');
    expect(source).toBeNull();
  });

  it('takes both files from the requested format', () => {
    const { img, source } = render({
      image: {
        url: '/light.png',
        urlDark: '/dark.png',
        formats: { thumbnail: { url: '/light-small.png', urlDark: '/dark-small.png' } }
      },
      format: 'thumbnail'
    });
    expect(img.getAttribute('src')).toBe('/light-small.png');
    expect(source?.getAttribute('srcset')).toBe('/dark-small.png');
  });

  it("uses the given alt, else the image object's, else an empty one", () => {
    const image = { url: '/light.png', alt: 'Stored' };
    expect(render({ image, alt: 'Given' }).img.getAttribute('alt')).toBe('Given');
    teardown?.();
    expect(render({ image }).img.getAttribute('alt')).toBe('Stored');
    teardown?.();
    expect(render({ image: { url: '/light.png' } }).img.getAttribute('alt')).toBe('');
  });

  it('passes other attributes to the img', () => {
    const { img } = render({
      image: { url: '/light.png' },
      class: 'max-w-full',
      'data-testid': 'portrait'
    } as ImageProps);
    expect(img.className).toBe('max-w-full');
    expect(img.getAttribute('data-testid')).toBe('portrait');
  });
});
