import { TextPropertyFilter } from '@openvaa/filters';
import type { AnyEntityVariant } from '@openvaa/data';

/**
 * Create a text filter whose changes are reactive. Call it at component init.
 * @param options.getLocale - A getter for the locale the text is matched in.
 * @param options.getProperty - A getter for the property of an entity to search. There is no filter without one. @default () => 'name'
 * @returns An object with a reactive `filter`. The filter itself is the same object after its text changes, so read `filter` where its results are used, not through a `$derived` of its own.
 */
export function textSearch({
  getLocale,
  getProperty = () => 'name'
}: {
  getLocale: () => string;
  getProperty?: () => keyof AnyEntityVariant | undefined;
}): { readonly filter: TextPropertyFilter<MaybeWrappedEntityVariant> | undefined } {
  const filter = $derived.by(() => {
    const property = getProperty();
    return property ? new TextPropertyFilter<MaybeWrappedEntityVariant>({ property }, getLocale()) : undefined;
  });

  let version = $state(0);
  $effect(() => {
    const current = filter;
    function update(): void {
      version++;
    }
    current?.onChange(update);
    return () => current?.onChange(update, false);
  });

  return {
    get filter() {
      void version;
      return filter;
    }
  };
}
