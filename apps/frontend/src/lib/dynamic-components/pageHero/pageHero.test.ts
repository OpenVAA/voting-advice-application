import { describe, expect, it } from 'vitest';
import { pageHeroInFigure, pageHeroVideo } from './pageHero';
import type { StoredVideoField } from '@openvaa/app-shared';
import type { ResolvedPageHero } from '#lib/contexts/app/appCustomization.type.ts';

const VIDEO: StoredVideoField = { title: 'T', sources: ['/v.webm'], poster: '/p.jpg', captions: '/c.vtt' };
const IMAGE: ResolvedPageHero = { type: 'image', image: { url: '/i.png' } };

describe('pageHeroInFigure', () => {
  it.each<[string, ResolvedPageHero | undefined, boolean]>([
    ['absent', undefined, true],
    ['emoji', { type: 'emoji' }, true],
    ['image', IMAGE, true],
    ['video', { type: 'video', video: VIDEO }, false],
    ['none', { type: 'none' }, false]
  ])('is %s -> %s', (_name, hero, expected) => {
    expect(pageHeroInFigure(hero)).toBe(expected);
  });
});

describe('pageHeroVideo', () => {
  it('returns the video of a video hero only', () => {
    expect(pageHeroVideo({ type: 'video', video: VIDEO })).toBe(VIDEO);
    expect(pageHeroVideo(IMAGE)).toBeUndefined();
    expect(pageHeroVideo({ type: 'emoji' })).toBeUndefined();
    expect(pageHeroVideo(undefined)).toBeUndefined();
  });
});
