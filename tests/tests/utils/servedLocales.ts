/**
 * The locales a served application publishes on its HTML root, and a wait for a change of them to reach it.
 *
 * The server keeps each project's locales in a memo for a window and refreshes it after the window has passed, answering one more request from the old value. A write to the project's locales therefore reaches a fresh page load only after that window and one more request, and a caller that needs the new value polls for it.
 */

/** How long {@link awaitServedLocales} polls before failing. */
const SERVED_LOCALES_TIMEOUT_MS = 30_000;

/** The pause between two reads of {@link awaitServedLocales}. */
const SERVED_LOCALES_INTERVAL_MS = 500;

/** The default and the offered locales a document publishes. */
export interface ServedLocales {
  defaultLocale: string;
  locales: Array<string>;
}

/**
 * Read an attribute of a served document's HTML root.
 * @param html - The served document.
 * @param name - The attribute's name.
 * @returns The attribute's value, or the empty string when it is absent.
 */
export function readRootAttribute(html: string, name: string): string {
  const root = /<html\b[^>]*>/.exec(html)?.[0] ?? '';
  return new RegExp(`\\s${name}="([^"]*)"`).exec(root)?.[1] ?? '';
}

/**
 * Read the default and the offered locales off a served document's HTML root.
 * @param html - The served document.
 * @returns The `data-default-locale` value and the `data-locales` list, empty when an attribute is absent.
 */
export function readServedLocales(html: string): ServedLocales {
  const locales = readRootAttribute(html, 'data-locales');
  return {
    defaultLocale: readRootAttribute(html, 'data-default-locale'),
    locales: locales ? locales.split(',') : []
  };
}

/**
 * Poll a served document until it publishes the expected default and offered locales, the offered ones in any order. A server that already publishes them is read once.
 * @param options.read - Fetch a fresh copy of the document.
 * @param options.expected - The default and offered locales to wait for.
 * @throws Error naming the expected and the last served locales when the deadline passes.
 */
export async function awaitServedLocales({
  read,
  expected
}: {
  read: () => Promise<string>;
  expected: ServedLocales;
}): Promise<void> {
  const deadline = Date.now() + SERVED_LOCALES_TIMEOUT_MS;
  for (;;) {
    const served = readServedLocales(await read());
    if (sameLocales(served, expected)) return;
    if (Date.now() >= deadline)
      throw new Error(
        `The served application did not publish the expected locales within ${SERVED_LOCALES_TIMEOUT_MS} ms: expected ${describeLocales(expected)}, served ${describeLocales(served)}.`
      );
    await new Promise((resolve) => setTimeout(resolve, SERVED_LOCALES_INTERVAL_MS));
  }
}

function sameLocales(a: ServedLocales, b: ServedLocales): boolean {
  return a.defaultLocale === b.defaultLocale && [...a.locales].sort().join(',') === [...b.locales].sort().join(',');
}

function describeLocales({ defaultLocale, locales }: ServedLocales): string {
  return `${defaultLocale}; ${[...locales].sort().join(',')}`;
}
