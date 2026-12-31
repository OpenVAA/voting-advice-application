import { flushSync } from 'svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { textSearch } from './textSearch.svelte';

describe('textSearch', () => {
  let cleanup: (() => void) | undefined;
  afterEach(() => cleanup?.());

  function setup(getProperty?: Parameters<typeof textSearch>[0]['getProperty']) {
    const source = $state({ locale: 'en' });
    let search!: ReturnType<typeof textSearch>;
    const found: Array<boolean | undefined> = [];
    cleanup = $effect.root(() => {
      search = textSearch({ getLocale: () => source.locale, getProperty });
      $effect(() => {
        found.push(search.filter?.testValue('Banana'));
      });
    });
    flushSync();
    return { found, search, source };
  }

  it('reruns its readers when the text changes', () => {
    const { found, search } = setup();
    search.filter!.include = 'apple';
    flushSync();
    search.filter!.include = 'ban';
    flushSync();
    expect(found).toEqual([true, false, true]);
  });

  it('follows the filter made for a new locale', () => {
    const { found, search, source } = setup();
    const first = search.filter;
    source.locale = 'fi';
    flushSync();
    expect(search.filter).not.toBe(first);
    search.filter!.include = 'apple';
    flushSync();
    expect(found.at(-1)).toBe(false);
  });

  it('searches the entity property asked for, by default its name, and has no filter without one', () => {
    expect(setup().search.filter!.options.property).toBe('name');
    expect(setup(() => 'shortName').search.filter!.options.property).toBe('shortName');
    expect(setup(() => undefined).search.filter).toBeUndefined();
  });
});
