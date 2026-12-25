/**
 * The dotted-path vocabulary of the table form: header parsing, object expansion into leaf paths, and path reads and writes.
 */

import { describe, expect, it } from 'vitest';
import { expandObjectPaths, getPath, isEqualJson, isSafePathKey, parsePathColumn, setPath } from './paths';

const ROOTS = ['choices', 'custom_data', 'settings', 'color'];

describe('parsePathColumn', () => {
  it('parses a choice label column from the right, so a choice id may hold dots', () => {
    expect(parsePathColumn('choices.a.b.label.fi', ROOTS)).toEqual({
      root: 'choices',
      choiceId: 'a.b',
      key: 'label',
      locale: 'fi'
    });
  });

  it('parses a choice normalizableValue column', () => {
    expect(parsePathColumn('choices.1.normalizableValue', ROOTS)).toEqual({
      root: 'choices',
      choiceId: '1',
      key: 'normalizableValue'
    });
  });

  it('parses custom_data, settings and color paths', () => {
    expect(parsePathColumn('custom_data.infoSections', ROOTS)).toEqual({ root: 'custom_data', path: ['infoSections'] });
    expect(parsePathColumn('custom_data.video.url', ROOTS)).toEqual({ root: 'custom_data', path: ['video', 'url'] });
    expect(parsePathColumn('settings.min', ROOTS)).toEqual({ root: 'settings', path: ['min'] });
    expect(parsePathColumn('color.dark', ROOTS)).toEqual({ root: 'color', path: ['dark'] });
  });

  it.each(['name.fi', 'choices', 'custom_data', 'custom_data.', 'custom_data.a..b', 'choices.1.id', 'image.x', 'id.a'])(
    'answers undefined for %j',
    (text) => {
      expect(parsePathColumn(text, ROOTS)).toBeUndefined();
    }
  );
});

describe('expandObjectPaths', () => {
  it('expands objects into leaf paths, keeping arrays as leaves and dotted keys and empty objects in the residue', () => {
    expect(expandObjectPaths({ a: 1, b: { c: 'x', d: [1] }, 'e.f': 2, g: {} })).toEqual({
      leaves: [
        [['a'], 1],
        [['b', 'c'], 'x'],
        [['b', 'd'], [1]]
      ],
      residue: { 'e.f': 2, g: {} }
    });
  });

  it('keeps a nested residue under its parent key, and null as a leaf', () => {
    expect(expandObjectPaths({ b: { c: null, g: {}, 'x.y': 1 } })).toEqual({
      leaves: [[['b', 'c'], null]],
      residue: { b: { g: {}, 'x.y': 1 } }
    });
  });

  it('keeps an empty key and an unsafe key in the residue', () => {
    const object = JSON.parse('{"":1,"__proto__":{"a":1},"ok":2}') as Record<string, unknown>;
    const { leaves, residue } = expandObjectPaths(object);
    expect(leaves).toEqual([[['ok'], 2]]);
    expect(Object.keys(residue)).toEqual(['', '__proto__']);
    expect(Object.getPrototypeOf(residue)).toBe(Object.prototype);
  });
});

describe('getPath and setPath', () => {
  it('reads a path, answering undefined past a missing or non-object step', () => {
    const object = { a: { b: 1 }, c: 2 };
    expect(getPath(object, ['a', 'b'])).toBe(1);
    expect(getPath(object, ['a', 'x'])).toBeUndefined();
    expect(getPath(object, ['c', 'x'])).toBeUndefined();
  });

  it('writes a path into a new object, leaving the input untouched', () => {
    const object = { a: { b: 1 }, c: 2 };
    const written = setPath(object, ['a', 'd', 'e'], 'x');
    expect(written).toEqual({ a: { b: 1, d: { e: 'x' } }, c: 2 });
    expect(object).toEqual({ a: { b: 1 }, c: 2 });
  });

  it.each(['__proto__', 'constructor', 'prototype'])('refuses the unsafe segment %s', (key) => {
    expect(isSafePathKey(key)).toBe(false);
    expect(() => setPath({}, ['a', key], 1)).toThrow();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

describe('isEqualJson', () => {
  it('compares objects regardless of key order and arrays in order', () => {
    expect(isEqualJson({ a: 1, b: [1, { c: null }] }, { b: [1, { c: null }], a: 1 })).toBe(true);
    expect(isEqualJson([1, 2], [2, 1])).toBe(false);
    expect(isEqualJson({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(isEqualJson('1', 1)).toBe(false);
  });
});
