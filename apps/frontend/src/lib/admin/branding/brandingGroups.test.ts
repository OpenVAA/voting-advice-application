import { describe, expect, test } from 'vitest';
import {
  BRANDING_GROUPS,
  groupOfMember,
  IMAGE_SLOTS,
  isImageSlot,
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

describe('IMAGE_SLOTS', () => {
  test('are the members of the images group', () => {
    expect([...IMAGE_SLOTS]).toEqual([...BRANDING_GROUPS.images]);
  });

  test("are the six image members in the editor's order", () => {
    expect([...IMAGE_SLOTS]).toEqual([
      'publisherLogo',
      'favicon',
      'poster',
      'contestantPoster',
      'adminPoster',
      'shareImage'
    ]);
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

describe('PAGE_HERO_SLOTS', () => {
  test("are the five content page heroes in the editor's order", () => {
    expect([...PAGE_HERO_SLOTS]).toEqual(['aboutHero', 'infoHero', 'privacyHero', 'introHero', 'resultsHero']);
  });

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
