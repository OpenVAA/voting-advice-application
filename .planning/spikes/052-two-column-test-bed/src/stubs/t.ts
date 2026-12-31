const files = import.meta.glob(
  '../../../../../apps/frontend/messages/en/{common,components,bookmarks,dynamic,entityCard,entityDetails,entityList,questions,results}.json',
  { eager: true, import: 'default' }
) as Record<string, Record<string, unknown>>;
const messages = Object.assign({}, ...Object.values(files));

/** The app's English texts, with parameters and the simple plural forms its message files use. */
export function t(key: string, params: Record<string, unknown> = {}): string {
  let found: unknown = key.split('.').reduce<any>((o, k) => o?.[k], messages);
  if (Array.isArray(found)) {
    const match = found[0].match as Record<string, string>;
    const hit = Object.keys(match).find((k) =>
      k.split(',').every((c) => {
        const [name, value] = c.trim().split('=');
        return value === '*' || String(params[name]) === value;
      })
    );
    found = hit ? match[hit] : undefined;
  }
  return typeof found === 'string' ? found.replace(/\{(\w+)\}/g, (_, p) => String(params[p] ?? '')) : key;
}
