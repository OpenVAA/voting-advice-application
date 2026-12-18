import { describe, expect, test } from 'vitest';
import { BRANDING_GROUPS, groupOfMember, IMAGE_SLOTS, issuesOutsideGroup } from './brandingGroups';

describe('groupOfMember', () => {
  test('names the group each branding member belongs to', () => {
    expect(groupOfMember('theme')).toBe('colours');
    expect(groupOfMember('font')).toBe('font');
    expect(groupOfMember('publisherLogo')).toBe('images');
    expect(groupOfMember('favicon')).toBe('images');
    expect(groupOfMember('poster')).toBe('images');
    expect(groupOfMember('contestantPoster')).toBe('images');
    expect(groupOfMember('adminPoster')).toBe('images');
    expect(groupOfMember('shareImage')).toBe('images');
    expect(groupOfMember('partnerLogos')).toBe('partnerLogos');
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

  test('a path that only begins with a member name is outside that member', () => {
    expect(issuesOutsideGroup([{ path: 'fontx', message: 'x' }], 'font')).toHaveLength(1);
  });
});

describe('IMAGE_SLOTS', () => {
  test('are the members of the images group', () => {
    expect([...IMAGE_SLOTS]).toEqual([...BRANDING_GROUPS.images]);
  });

  test('are the six image members in the editor\'s order', () => {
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
