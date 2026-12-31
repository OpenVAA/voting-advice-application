const files = import.meta.glob(
  '../../../../../apps/frontend/messages/en/*.json',
  { eager: true, import: 'default' }
) as Record<string, Record<string, unknown>>;
const messages: Record<string, unknown> = {};
// A key such as `adminApp.questions` at the top of a file is a path
for (const file of Object.values(files))
  for (const [key, value] of Object.entries(file))
    merge(messages, key.split('.').reduceRight<unknown>((o, k) => ({ [k]: o }), value) as Record<string, unknown>);

function merge(to: Record<string, any>, from: Record<string, any>): void {
  for (const [k, v] of Object.entries(from))
    if (v && typeof v === 'object' && !Array.isArray(v)) merge((to[k] ??= {}), v);
    else to[k] = v;
}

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
