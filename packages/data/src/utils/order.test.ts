import { describe, expect, test } from 'vitest';
import { order } from './order';
import { DataObject, DataRoot, OBJECT_TYPE } from '../internal';
import type { DataObjectData } from '../internal';

describe('order', () => {
  class MockDataObject extends DataObject {
    readonly objectType = OBJECT_TYPE.Election;
  }
  const root = new DataRoot();
  const data: DataObjectData = { id: '1' };
  const order0 = new MockDataObject({ data, root });
  const order1 = new MockDataObject({ data: { ...data, order: 1 }, root });
  const order2 = new MockDataObject({ data: { ...data, order: 2 }, root });
  const ordered = [order1, order2, order0];
  test('sort in ascending order with unspecified last', () => {
    expect([order2, order0, order1].sort(order)).toEqual(ordered);
  });
  test('break ties by ascending id, including between unspecified orders', () => {
    const a1 = new MockDataObject({ data: { id: 'a', order: 1 }, root });
    const b1 = new MockDataObject({ data: { id: 'b', order: 1 }, root });
    const a = new MockDataObject({ data: { id: 'a' }, root });
    const b = new MockDataObject({ data: { id: 'b' }, root });
    expect([b, b1, a, a1].sort(order)).toEqual([a1, b1, a, b]);
  });
});
