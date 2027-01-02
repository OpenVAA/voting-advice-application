/**
 * `Avatar.svelte` asks for the thumbnail rendition first, falls back once to the original image when the rendition fails to load, and shows initials only when the original fails too.
 */

import { OBJECT_TYPE } from '@openvaa/data';
import { Match } from '@openvaa/matching';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Image as ImageObject } from '@openvaa/data';
import type { AvatarProps } from './Avatar.type';

vi.mock('#lib/contexts/component/index.ts', () => ({
  getComponentContext: () => ({
    t: (key: string) => key
  })
}));

const Avatar = (await import('./Avatar.svelte')).default;

const ORIGINAL = 'https://example.test/storage/v1/object/public/public-assets/p/candidates/c1/a.jpg';
const THUMBNAIL =
  'https://example.test/storage/v1/render/image/public/public-assets/p/candidates/c1/a.jpg?width=100&height=100&resize=cover';
const OTHER_ORIGINAL = 'https://example.test/storage/v1/object/public/public-assets/p/candidates/c2/b.jpg';
const OTHER_THUMBNAIL =
  'https://example.test/storage/v1/render/image/public/public-assets/p/candidates/c2/b.jpg?width=100&height=100&resize=cover';

/**
 * Build the minimal entity `Avatar` reads: a name, a short name, no colour and the given image.
 * @param image - The entity's image, if any.
 * @param name - The entity's name.
 * @returns An entity as `Avatar` accepts it.
 */
function entityWith(image: ImageObject | null, name = 'Alice Example'): AvatarProps['entity'] {
  return { name, shortName: '', color: null, image } as unknown as AvatarProps['entity'];
}

const WITH_THUMBNAIL: ImageObject = { url: ORIGINAL, formats: { thumbnail: { url: THUMBNAIL } } };

let component: ReturnType<typeof mount> | undefined;
let target: HTMLElement;

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
});

function render(props: AvatarProps): { props: AvatarProps } {
  target = document.body.appendChild(document.createElement('div'));
  const state = $state(props);
  component = mount(Avatar, { target, props: state });
  flushSync();
  return { props: state };
}

function img(): HTMLImageElement | null {
  return target.querySelector('img');
}

function fire(type: 'error' | 'load'): void {
  img()!.dispatchEvent(new Event(type));
  flushSync();
}

describe('Avatar', () => {
  it('shows a plain subject that is no entity object', () => {
    render({ entity: { name: 'Alice Example', image: { url: ORIGINAL } } });
    expect(img()?.getAttribute('src')).toBe(ORIGINAL);
    fire('error');
    expect(target.textContent?.trim()).toBe('AE');
  });

  it('shows the entity inside its nomination and match', () => {
    const entity = { objectType: OBJECT_TYPE.Candidate, name: 'Alice Example' };
    const nomination = { objectType: OBJECT_TYPE.CandidateNomination, name: 'Nomination', entity };
    render({ entity: new Match({ target: nomination as never, distance: 0 }) as never });
    expect(target.textContent?.trim()).toBe('AE');
  });

  it('asks for the thumbnail rendition first', () => {
    render({ entity: entityWith(WITH_THUMBNAIL) });
    expect(img()?.getAttribute('src')).toBe(THUMBNAIL);
  });

  it('falls back to the original image when the thumbnail fails, without showing initials', () => {
    render({ entity: entityWith(WITH_THUMBNAIL) });
    fire('error');
    expect(img()?.getAttribute('src')).toBe(ORIGINAL);
    expect(target.textContent?.trim()).toBe('');
  });

  it('shows initials only after the original fails too', () => {
    render({ entity: entityWith(WITH_THUMBNAIL) });
    fire('error');
    fire('error');
    expect(img()).toBeNull();
    expect(target.textContent?.trim()).toBe('AE');
  });

  it('keeps the original image once it loads after the fallback', () => {
    render({ entity: entityWith(WITH_THUMBNAIL) });
    fire('error');
    fire('load');
    expect(img()?.getAttribute('src')).toBe(ORIGINAL);
    expect(target.querySelector('figure')?.classList.contains('rounded-md')).toBe(true);
  });

  it('links the full image to the original before and after the fallback', () => {
    render({ entity: entityWith(WITH_THUMBNAIL), linkFullImage: true });
    expect(target.querySelector('a')?.getAttribute('href')).toBe(ORIGINAL);
    fire('error');
    expect(target.querySelector('a')?.getAttribute('href')).toBe(ORIGINAL);
    expect(img()?.getAttribute('src')).toBe(ORIGINAL);
  });

  it('asks for the thumbnail again when it is given another entity after a fallback', () => {
    const { props } = render({ entity: entityWith(WITH_THUMBNAIL) });
    fire('error');
    fire('error');
    expect(img()).toBeNull();
    props.entity = entityWith({ url: OTHER_ORIGINAL, formats: { thumbnail: { url: OTHER_THUMBNAIL } } }, 'Bob Other');
    flushSync();
    expect(img()?.getAttribute('src')).toBe(OTHER_THUMBNAIL);
  });

  it('shows the original first for an image without formats, and initials after one failure', () => {
    render({ entity: entityWith({ url: ORIGINAL }) });
    expect(img()?.getAttribute('src')).toBe(ORIGINAL);
    fire('error');
    expect(img()).toBeNull();
    expect(target.textContent?.trim()).toBe('AE');
  });
});
