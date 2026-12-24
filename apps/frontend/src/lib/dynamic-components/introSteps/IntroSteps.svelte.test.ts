/**
 * `IntroSteps`, mounted against a fake voter context, for which steps it lists and in which order: choosing the elections and the constituency when each is a choice among the elections on offer, the elections after the constituency while a constituency group comes first, then the opinions, the importance of each question while weights are on, the results and the details. It renders nothing until the data root holds elections, and renders the list once they are provided.
 *
 * The fake context's members are getters over one box, as the real accessors are; its data root is a real `DataRoot` whose updates bump a `$state` version, as the data context's does. Messages are their keys.
 */

import { dynamicSettings, getQuestionWeightOptions, staticSettings } from '@openvaa/app-shared';
import { DataRoot } from '@openvaa/data';
import { flushSync, mount, unmount } from 'svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { expectNoAxeViolations } from '#lib/testing/axe.ts';
import type { ElectionData } from '@openvaa/data';
import type { NominationCount } from '#lib/api/base/dataTypes.ts';

const KEY = 'dynamic.intro.list';

const ELECTIONS = {
  regional: { id: 'regional', name: 'Regional', constituencyGroupIds: ['regions'] },
  county: { id: 'county', name: 'County', constituencyGroupIds: ['regions'] },
  national: { id: 'national', name: 'National', constituencyGroupIds: ['nation'] }
} satisfies Record<string, ElectionData>;

/** Provide the elections and the constituency groups to a data root. */
function provide(dataRoot: DataRoot, elections: Array<ElectionData>): void {
  dataRoot.provideElectionData(elections);
  dataRoot.provideConstituencyData({
    groups: [
      { id: 'nation', constituencyIds: ['whole-country'] },
      { id: 'regions', constituencyIds: ['region-1', 'region-2'] }
    ],
    constituencies: [
      { id: 'whole-country', name: 'The whole country' },
      { id: 'region-1', name: 'Region 1' },
      { id: 'region-2', name: 'Region 2' }
    ]
  });
}

let version = $state(0);
const box = { dataRoot: new DataRoot(), appSettings: settingsWith() };

function settingsWith(elections: Partial<AppSettings['elections']> = {}): AppSettings {
  return { ...staticSettings, ...dynamicSettings, elections: { ...dynamicSettings.elections, ...elections } };
}

/** Give the box a fresh data root whose updates bump the version. */
function freshRoot(): DataRoot {
  const dataRoot = new DataRoot();
  dataRoot.subscribe(() => version++);
  box.dataRoot = dataRoot;
  version++;
  return dataRoot;
}

const context = {
  t: (key: string) => key,
  get appSettings() {
    return box.appSettings;
  },
  get dataRoot() {
    void version;
    return box.dataRoot;
  },
  questionWeights: {
    get enabled() {
      return getQuestionWeightOptions(box.appSettings.matching.questionWeights).length > 0;
    }
  }
};

vi.mock('#lib/contexts/voter/index.ts', () => ({ getVoterContext: () => context }));

const { IntroSteps } = await import('./index');

let target: HTMLElement;
let component: ReturnType<typeof mount> | undefined;

function render(props: Record<string, unknown> = {}): void {
  target = document.body.appendChild(document.createElement('div'));
  component = mount(IntroSteps, { target, props });
  flushSync();
}

function items(): Array<string> {
  return [...target.querySelectorAll('ol > li')].map((li) => li.textContent?.trim() ?? '');
}

afterEach(() => {
  if (component) unmount(component);
  component = undefined;
  target?.remove();
  box.appSettings = settingsWith();
});

describe('IntroSteps', () => {
  it('lists choosing the elections, then the constituency, then the rest', async () => {
    provide(freshRoot(), [ELECTIONS.regional, ELECTIONS.county]);
    render({ 'data-testid': 'steps' });
    expect(items()).toEqual([
      `${KEY}.elections`,
      `${KEY}.constituencies`,
      `${KEY}.opinions`,
      `${KEY}.results`,
      `${KEY}.details`
    ]);
    const list = target.querySelector('ol')!;
    expect(list.getAttribute('data-testid')).toBe('steps');
    expect(list.className).toContain('list-circled');
    await expectNoAxeViolations(target);
  });

  it('lists the constituency before the elections while a constituency group comes first', () => {
    box.appSettings = settingsWith({ startFromConstituencyGroup: 'regions' });
    provide(freshRoot(), [ELECTIONS.regional, ELECTIONS.county]);
    render();
    expect(items()).toEqual([
      `${KEY}.constituencies`,
      `${KEY}.elections`,
      `${KEY}.opinions`,
      `${KEY}.results`,
      `${KEY}.details`
    ]);
  });

  it('lists only the opinions, the results and the details when nothing is to be chosen', () => {
    provide(freshRoot(), [ELECTIONS.national]);
    render();
    expect(items()).toEqual([`${KEY}.opinions`, `${KEY}.results`, `${KEY}.details`]);
  });

  it('lists no step for choosing the elections when only one has nominations', () => {
    const nominationCounts: Array<NominationCount> = [
      { electionId: 'county', constituencyId: 'region-1', entityType: 'candidate', electionRound: 1, count: 2 }
    ];
    provide(freshRoot(), [ELECTIONS.regional, ELECTIONS.county]);
    render({ nominationCounts });
    expect(items()).toEqual([`${KEY}.constituencies`, `${KEY}.opinions`, `${KEY}.results`, `${KEY}.details`]);
  });

  it('renders no list until the data root holds elections, then the list', () => {
    const dataRoot = freshRoot();
    render({ 'data-testid': 'steps' });
    expect(target.querySelector('ol')).toBeNull();
    provide(dataRoot, [ELECTIONS.regional, ELECTIONS.county]);
    flushSync();
    expect(target.querySelector('[data-testid="steps"]')).not.toBeNull();
    expect(items()).toHaveLength(5);
  });

  it('lists the importance step right after the opinions while weights are on', () => {
    box.appSettings = {
      ...settingsWith(),
      matching: { ...dynamicSettings.matching, questionWeights: 'half-normal-double' }
    };
    provide(freshRoot(), [ELECTIONS.national]);
    render();
    expect(items()).toEqual([`${KEY}.opinions`, `${KEY}.questionWeights`, `${KEY}.results`, `${KEY}.details`]);
  });

  it('lists no importance step while weights are off', () => {
    box.appSettings = { ...settingsWith(), matching: { ...dynamicSettings.matching, questionWeights: 'none' } };
    provide(freshRoot(), [ELECTIONS.national]);
    render();
    expect(items()).not.toContain(`${KEY}.questionWeights`);
  });

  it('merges a given class with its own', () => {
    provide(freshRoot(), [ELECTIONS.national]);
    render({ class: 'mx-auto' });
    const list = target.querySelector('ol')!;
    expect(list.className).toContain('mx-auto');
    expect(list.className).toContain('w-fit');
  });
});
