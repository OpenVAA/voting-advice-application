import { describe, expect, test } from 'vitest';
import {
  groupOfMember,
  IMAGE_SLOTS,
  isImageSlot,
  isLocalizedSlot,
  isPageHeroSlot,
  issuesOutsideGroup,
  PAGE_HERO_SLOTS,
  pageOfHeroSlot
} from './brandingGroups';

describe('groupOfMember', () => {
  test('names the group each branding member belongs to', () => {
    expect(groupOfMember('theme')).toBe('colors');
    expect(groupOfMember('font')).toBe('font');
    expect(groupOfMember('publisherLogo')).toBe('images');
    expect(groupOfMember('favicon')).toBe('images');
    expect(groupOfMember('poster')).toBe('images');
    expect(groupOfMember('contestantPoster')).toBe('images');
    expect(groupOfMember('adminPoster')).toBe('images');
    expect(groupOfMember('shareImage')).toBe('images');
    expect(groupOfMember('partnerLogos')).toBe('partnerLogos');
    expect(groupOfMember('pages')).toBe('pages');
  });

  test('a member outside branding belongs to no group', () => {
    expect(groupOfMember('translationOverrides')).toBeUndefined();
    expect(groupOfMember('publisherName')).toBeUndefined();
    expect(groupOfMember('(root)')).toBeUndefined();
  });
});

describe('issuesOutsideGroup', () => {
  const issues = [
    { path: 'font.faces', message: 'a' },
    { path: 'font', message: 'b' },
    { path: 'theme.light', message: 'c' },
    { path: '(root)', message: 'd' },
    { path: 'poster.alt.en', message: 'e' }
  ];

  test('keeps only the issues whose first path segment is not in the group', () => {
    expect(issuesOutsideGroup(issues, 'font').map(({ message }) => message)).toEqual(['c', 'd', 'e']);
    expect(issuesOutsideGroup(issues, 'images').map(({ message }) => message)).toEqual(['a', 'b', 'c', 'd']);
  });

  test("a page hero's issue lies inside the pages group", () => {
    expect(issuesOutsideGroup([{ path: 'pages.about.hero.type', message: 'x' }], 'pages')).toEqual([]);
    expect(issuesOutsideGroup([{ path: 'pages.about.hero.type', message: 'x' }], 'images')).toHaveLength(1);
  });

  test('a path that only begins with a member name is outside that member', () => {
    expect(issuesOutsideGroup([{ path: 'fontx', message: 'x' }], 'font')).toHaveLength(1);
  });
});

describe('isImageSlot', () => {
  test('tells an image slot from any other value', () => {
    expect(isImageSlot('poster')).toBe(true);
    expect(isImageSlot('aboutHero')).toBe(false);
    expect(isImageSlot('theme')).toBe(false);
    expect(isImageSlot(undefined)).toBe(false);
    expect(isImageSlot(7)).toBe(false);
  });
});

describe('isLocalizedSlot', () => {
  test('is true of every image slot and page hero slot but the favicon', () => {
    expect([...IMAGE_SLOTS, ...PAGE_HERO_SLOTS].filter((slot) => !isLocalizedSlot(slot))).toEqual(['favicon']);
  });
});

describe('PAGE_HERO_SLOTS', () => {
  test('each names its content page', () => {
    expect(PAGE_HERO_SLOTS.map(pageOfHeroSlot)).toEqual(['about', 'info', 'privacy', 'intro', 'results']);
    expect(pageOfHeroSlot('resultsHero')).toBe('results');
  });

  test('isPageHeroSlot tells a page hero slot from any other value', () => {
    expect(isPageHeroSlot('aboutHero')).toBe(true);
    expect(isPageHeroSlot('resultsHero')).toBe(true);
    expect(isPageHeroSlot('poster')).toBe(false);
    expect(isPageHeroSlot('about')).toBe(false);
    expect(isPageHeroSlot(undefined)).toBe(false);
    expect(isPageHeroSlot(7)).toBe(false);
  });
});
