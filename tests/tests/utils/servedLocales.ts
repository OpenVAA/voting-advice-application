/**
 * The locales a served application publishes on its HTML root, and a wait for a change of them to reach it.
 *
 * The server keeps each project's locales in a memo for a window and refreshes it after the window has passed, answering one more request from the old value. A write to the project's locales therefore reaches a fresh page load only after that window and one more request, and a caller that needs the new value polls for it.
 */

/** The default and the offered locales a document publishes. */
export interface ServedLocales {
  defaultLocale: string;
  locales: Array<string>;
}

/**
 * Read the default and the offered locales off a served document's HTML root.
 * @param html - The served document.
 * @returns The `data-default-locale` value and the `data-locales` list, empty when an attribute is absent.
 */
export function readServedLocales(html: string): ServedLocales {
  const root = /<html\b[^>]*>/.exec(html)?.[0] ?? '';
  const attribute = (name: string) => new RegExp(`\\s${name}="([^"]*)"`).exec(root)?.[1] ?? '';
  const locales = attribute('data-locales');
  return { defaultLocale: attribute('data-default-locale'), locales: locales ? locales.split(',') : [] };
}

/**
 * Poll a served document until it publishes the expected default and offered locales, the offered ones in any order. A server that already publishes them is read once.
 * @param options.read - Fetch a fresh copy of the document.
 * @param options.expected - The default and offered locales to wait for.
 * @param options.timeoutMs - How long to poll before failing.
 * @param options.intervalMs - The pause between two reads.
 * @param options.now - The clock.
 * @param options.sleep - The pause.
 * @throws Error naming the expected and the last served locales when the deadline passes.
 */
export async function awaitServedLocales({
  read,
  expected,
  timeoutMs = 30_000,
  intervalMs = 500,
  now = Date.now,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
}: {
  read: () => Promise<string>;
  expected: ServedLocales;
  timeoutMs?: number;
  intervalMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}): Promise<void> {
  const deadline = now() + timeoutMs;
  for (;;) {
    const served = readServedLocales(await read());
    if (sameLocales(served, expected)) return;
    if (now() >= deadline)
      throw new Error(
        `The served application did not publish the expected locales within ${timeoutMs} ms: expected ${describeLocales(expected)}, served ${describeLocales(served)}.`
      );
    await sleep(intervalMs);
  }
}

function sameLocales(a: ServedLocales, b: ServedLocales): boolean {
  return a.defaultLocale === b.defaultLocale && [...a.locales].sort().join(',') === [...b.locales].sort().join(',');
}

function describeLocales({ defaultLocale, locales }: ServedLocales): string {
  return `${defaultLocale}; ${[...locales].sort().join(',')}`;
}
