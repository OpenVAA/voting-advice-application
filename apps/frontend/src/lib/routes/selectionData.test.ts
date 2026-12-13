/**
 * The settings and the temporary data root `selectionDataOf` builds from the root load's data: no answer when one of the three reads failed, a data root holding the elections and constituencies given, and the settings merged over the static and the build-time settings, as the application context merges them.
 */

import { dynamicSettings, staticSettings } from '@openvaa/app-shared';
import { describe, expect, it } from 'vitest';
import { mergeInitialAppSettings } from '#lib/utils/settings.ts';
import { selectionDataOf } from './selectionData';
import type { DynamicSettings } from '@openvaa/app-shared';
import type { RootSelectionData } from './selectionData';

const ROOT_DATA: RootSelectionData = {
  appSettingsData: { elections: { disallowSelection: true } } as DynamicSettings,
  electionData: [{ id: 'election-1', name: 'Election 1', constituencyGroupIds: ['regions'] }],
  constituencyData: {
    groups: [{ id: 'regions', constituencyIds: ['region-1', 'region-2'] }],
    constituencies: [
      { id: 'region-1', name: 'Region 1' },
      { id: 'region-2', name: 'Region 2' }
    ]
  }
};

describe('selectionDataOf', () => {
  it('builds a data root holding the elections and constituencies given', () => {
    const selectionData = selectionDataOf(ROOT_DATA);

    expect(selectionData?.dataRoot.elections.map(({ id }) => id)).toEqual(['election-1']);
    expect(
      selectionData?.dataRoot.getElection('election-1').constituencyGroups[0].constituencies.map(({ id }) => id)
    ).toEqual(['region-1', 'region-2']);
  });

  it('builds a fresh data root on every call', () => {
    expect(selectionDataOf(ROOT_DATA)?.dataRoot).not.toBe(selectionDataOf(ROOT_DATA)?.dataRoot);
  });

  it('merges the settings over the static and the build-time settings', () => {
    const selectionData = selectionDataOf(ROOT_DATA);

    expect(selectionData?.appSettings).toEqual(
      mergeInitialAppSettings(staticSettings, dynamicSettings, ROOT_DATA.appSettingsData)
    );
    expect(selectionData?.appSettings.elections.disallowSelection).toBe(true);
    expect(selectionData?.appSettings.entities).toBeDefined();
  });

  it.each(['appSettingsData', 'electionData', 'constituencyData'] as const)(
    'answers undefined when the read of %s failed',
    (member) => {
      expect(selectionDataOf({ ...ROOT_DATA, [member]: new Error('read failed') })).toBeUndefined();
    }
  );
});
