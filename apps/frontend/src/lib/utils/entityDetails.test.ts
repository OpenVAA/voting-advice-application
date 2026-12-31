import { describe, expect, it } from 'vitest';
import { entityContents } from './entityDetails';
import type { EntityType } from '@openvaa/data';

type Options = Parameters<typeof entityContents>[0];

function contentsOf(
  entityType: EntityType,
  contents: Partial<Options['appSettings']['entityDetails']['contents']>,
  excludeTabs?: Options['excludeTabs']
) {
  const appSettings = { entityDetails: { contents } } as Options['appSettings'];
  return entityContents({ appSettings, entityType, excludeTabs });
}

describe('entityContents', () => {
  it("follows the setting's contents and order", () => {
    expect(contentsOf('organization', { organization: ['children', 'info'] })).toEqual(['children', 'info']);
  });

  it.each<[EntityType, ReturnType<typeof entityContents>]>([
    ['candidate', ['info', 'opinions']],
    ['faction', ['info', 'opinions']],
    ['organization', ['info', 'opinions', 'children']],
    ['alliance', ['info', 'children']]
  ])('has contents for a %s the setting leaves out or empty', (entityType, expected) => {
    expect(contentsOf(entityType, {})).toEqual(expected);
    expect(contentsOf(entityType, { [entityType]: [] })).toEqual(expected);
  });

  it('leaves out the excluded contents, and falls back to info and opinions when nothing is left', () => {
    expect(contentsOf('alliance', {}, ['children'])).toEqual(['info']);
    expect(contentsOf('organization', { organization: ['children'] }, ['children'])).toEqual(['info', 'opinions']);
  });
});
