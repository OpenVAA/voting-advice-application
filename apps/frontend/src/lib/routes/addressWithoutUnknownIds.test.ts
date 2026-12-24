import { DataRoot } from '@openvaa/data';
import { describe, expect, it } from 'vitest';
import { addressWithoutUnknownIds } from './addressWithoutUnknownIds';

const dataRoot = new DataRoot();
dataRoot.provideElectionData([{ id: 'el-1', name: 'Election', constituencyGroupIds: ['group'] }]);
dataRoot.provideConstituencyData({
  groups: [{ id: 'group', constituencyIds: ['co-1', 'co-2'] }],
  constituencies: [
    { id: 'co-1', name: 'One' },
    { id: 'co-2', name: 'Two' }
  ]
});

function clean(search: string): string | undefined {
  return addressWithoutUnknownIds({ dataRoot, pathname: '/sv/results', search });
}

describe('addressWithoutUnknownIds', () => {
  it.each([
    '',
    '?electionId=el-1&constituencyId=co-1',
    '?constituencyId[0]=co-1&constituencyId[1]=co-2',
    '?electionId='
  ])('leaves an address with no unknown id alone (%s)', (search) => {
    expect(clean(search)).toBeUndefined();
  });

  it.each([
    ['?constituencyId=old', '/sv/results'],
    ['?electionId=old&constituencyId=old', '/sv/results'],
    ['?electionId=old&constituencyId=co-1', '/sv/results?constituencyId[0]=co-1'],
    ['?constituencyId[0]=old&constituencyId[1]=co-2&foo=a%26b', '/sv/results?constituencyId[0]=co-2&foo=a%26b']
  ])('drops the unknown ids and keeps the rest (%s)', (search, expected) => {
    const cleaned = clean(search);
    expect(cleaned).toBe(expected);
    // The cleaned address is final: a redirect to it does not lead to another.
    expect(clean(new URL(cleaned!, 'https://vaa.test').search)).toBeUndefined();
  });
});
