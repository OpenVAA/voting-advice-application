/**
 * `resolveStaticSettings` — an instance overlay merged over the shipped static settings and validated.
 *
 * Covers the empty overlay, the merge semantics an overlay relies on (objects merged, arrays replaced whole), the inputs rejected before the merge, a schema failure labelled with the overlay's file, and a `__proto__` key that must not reach `Object.prototype`.
 */

import { describe, expect, it } from 'vitest';
import { resolveStaticSettings } from './resolveStaticSettings';
import { staticSettings } from './staticSettings';

describe('resolveStaticSettings', () => {
  it('returns the base settings for an empty overlay', () => {
    expect(resolveStaticSettings({})).toEqual(staticSettings);
  });

  it('changes only the member an overlay names', () => {
    const resolved = resolveStaticSettings({ admin: { email: 'a@b.fi' } });
    expect(resolved).toEqual({ ...staticSettings, admin: { email: 'a@b.fi' } });
  });

  it('merges a colour into its theme and keeps every other colour', () => {
    const resolved = resolveStaticSettings({ colors: { light: { primary: '#123456' } } });
    expect(resolved.colors.light).toEqual({ ...staticSettings.colors.light, primary: '#123456' });
    expect(resolved.colors.dark).toEqual(staticSettings.colors.dark);
  });

  it('fails an overlay whose colour breaks a contrast pair, naming the source, the scheme, the pair and the ratio', () => {
    expect(() => resolveStaticSettings({ colors: { light: { secondary: '#707070' } } })).toThrow(
      /^instance\/staticSettings\.json does not produce valid StaticSettings:[\s\S]*the light scheme fails 'secondary' on 'base-300': \d\.\d\d:1, below 4\.5:1[\s\S]*at colors\.light/
    );
  });

  it('replaces the locale list whole', () => {
    const supportedLocales = [{ code: 'fi', name: 'Suomi', isDefault: true }];
    const resolved = resolveStaticSettings({ supportedLocales });
    expect(resolved.supportedLocales).toEqual(supportedLocales);
  });

  it.each([
    ['null', null],
    ['an array', []],
    ['a string', 'settings']
  ])('rejects %s as the overlay', (_label, overlay) => {
    expect(() => resolveStaticSettings(overlay)).toThrow('instance/staticSettings.json must hold a JSON object');
  });

  it('rejects a data adapter in the overlay', () => {
    expect(() => resolveStaticSettings({ dataAdapter: { pageSize: 1000 } })).toThrow(
      /dataAdapter.*not instance-overlayable/
    );
  });

  it('names the source and the unknown key when the merged settings are invalid', () => {
    expect(() => resolveStaticSettings({ colours: {} })).toThrow(
      /^instance\/staticSettings\.json[\s\S]*Unrecognized key[\s\S]*colours/
    );
  });

  it('does not let a `__proto__` key reach Object.prototype', () => {
    const overlay: unknown = JSON.parse('{ "__proto__": { "polluted": true } }');
    expect(resolveStaticSettings(overlay)).toEqual(staticSettings);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
