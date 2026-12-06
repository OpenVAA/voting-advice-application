/**
 * Results portraits are small renditions that a second load takes from the browser cache.
 *
 * Read-only LEAF spec on `data-setup-base` (`e2e/base`). Voter routes are public (no auth, no own setup/teardown); the `answeredVoterPage` fixture lands on the results page of the base dataset.
 *
 * ## Mechanism (VERIFIED against the source)
 *
 * `Avatar` asks `Image` for the `thumbnail` format. `parseStoredImage` (`storageUrl.ts`) fills that format with Storage's render endpoint, `/storage/v1/render/image/public/<bucket>/<path>?width=100&height=100&resize=cover`, while the image's own `url` stays the original under `/storage/v1/object/public/`. Storage answers a rendition with the `Cache-Control` the object was uploaded with, and dev-seed uploads every base portrait with `STORED_IMAGE_CACHE_CONTROL` (`31536000, immutable`), so the browser may keep each rendition for a year without asking again. Locally the render endpoint answers only while Storage's image-transformation service runs (`[storage.image_transformation]` in `config.toml`); without it `Avatar` falls back to the original, which this spec reports as a failure rather than as a rendered portrait.
 *
 * The browser's own network log is read through a Chromium CDP session (`Network.*` events), so the project runs in Chromium only. No `page.route` or `context.route` may be installed in its context: Playwright serves a routed request around the HTTP cache, which would make the second load's cache hits impossible to observe. The browser cache is cleared before the first load, so every portrait of that load comes from the network and the second load can only hit what the first one stored.
 *
 * ## Rigidity contract (project E2E Hard Rule)
 *
 * Every assertion is HARD — no `expect.soft`, no try/catch around `expect()`, no `.catch` fallback, no route, no skip/flaky annotation. Both loads must request at least one portrait, so neither half can pass on an empty set.
 */

/* eslint-disable playwright/no-standalone-expect -- voterTest extends @playwright/test; expect is inside test body */
import { expect } from '@playwright/test';
import { voterJourneyTest as voterTest } from '../../fixtures/voter/voter-journey.fixture';
import { TIMEOUTS } from '../../helpers';
import { testIds } from '../../utils/testIds';
import type { Page } from '@playwright/test';

/** Every Storage request carries this path segment; the portraits are the only Storage requests the results page makes. */
const STORAGE_PATH = '/storage/v1/';
const RENDER_PATH = '/storage/v1/render/image/public/';
const ORIGINAL_PATH = '/storage/v1/object/public/';
/** A 100×100 rendition is a few kilobytes; an original portrait is hundreds. */
const MAX_RENDITION_BYTES = 20_000;
const ONE_YEAR = 'max-age=31536000';

/** What the CDP network log tells about one request. A memory-cache hit fires `requestServedFromCache`; a disk-cache hit sets `fromDiskCache` on the response. */
interface RequestRecord {
  url: string;
  status?: number;
  mimeType?: string;
  cacheControl?: string;
  fromDiskCache?: boolean;
  servedFromCache?: boolean;
  encodedDataLength?: number;
  finished?: boolean;
  failed?: boolean;
}

function fromCache(record: RequestRecord): boolean {
  return !!(record.fromDiskCache || record.servedFromCache);
}

/** Wait until the results list is visible and every image in it has loaded. */
async function waitForPortraits(page: Page): Promise<void> {
  const list = page.getByTestId(testIds.voter.results.list);
  await expect(list).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await expect(list.getByRole('img').first()).toBeVisible({ timeout: TIMEOUTS.slowPage });
  await expect
    .poll(
      () =>
        list.evaluate((node) =>
          Array.from(node.querySelectorAll('img')).every((img) => img.complete && img.naturalWidth > 0)
        ),
      { timeout: TIMEOUTS.slowPage }
    )
    .toBe(true);
}

voterTest.describe('voter-portrait-cache', () => {
  voterTest.setTimeout(TIMEOUTS.testMax);

  voterTest(
    'results portraits are renditions served from the browser cache on a second load',
    async ({ answeredVoterPage: page }) => {
      const records = new Map<string, RequestRecord>();
      const cdp = await page.context().newCDPSession(page);
      cdp.on('Network.requestWillBeSent', ({ requestId, request }) => {
        records.set(requestId, { ...records.get(requestId), url: request.url });
      });
      cdp.on('Network.requestServedFromCache', ({ requestId }) => {
        const record = records.get(requestId);
        if (record) record.servedFromCache = true;
      });
      cdp.on('Network.responseReceived', ({ requestId, response }) => {
        const record = records.get(requestId);
        if (!record) return;
        const header = Object.entries(response.headers).find(([name]) => name.toLowerCase() === 'cache-control');
        record.status = response.status;
        record.mimeType = response.mimeType;
        record.cacheControl = header ? String(header[1]) : undefined;
        record.fromDiskCache = response.fromDiskCache;
      });
      cdp.on('Network.loadingFinished', ({ requestId, encodedDataLength }) => {
        const record = records.get(requestId);
        if (!record) return;
        record.encodedDataLength = encodedDataLength;
        record.finished = true;
      });
      cdp.on('Network.loadingFailed', ({ requestId }) => {
        const record = records.get(requestId);
        if (record) record.failed = true;
      });
      await cdp.send('Network.enable');
      // The fixture's walk already fetched the portraits; clear the cache so the first load fetches them from the network.
      await cdp.send('Network.clearBrowserCache');

      const portraits = (): Array<RequestRecord> =>
        [...records.values()].filter((record) => record.url.includes(STORAGE_PATH));
      const settled = (): boolean => portraits().every((record) => record.finished || record.failed);

      // Load 1: a full load of the results page with an empty cache.
      await page.reload({ waitUntil: 'commit' });
      await waitForPortraits(page);
      await expect.poll(settled, { timeout: TIMEOUTS.slowPage }).toBe(true);

      const first = portraits();
      expect(first.length, 'the first load requested no portrait').toBeGreaterThan(0);
      expect(
        first.filter((record) => record.url.includes(ORIGINAL_PATH)).map((record) => record.url),
        'the first load fetched original portraits instead of renditions'
      ).toEqual([]);
      for (const record of first) {
        expect(record.url, 'a portrait request is not a rendition').toContain(RENDER_PATH);
        expect(record.failed, `rendition failed: ${record.url}`).toBeFalsy();
        expect(record.status, `rendition status: ${record.url}`).toBe(200);
        expect(fromCache(record), `rendition came from the cleared cache: ${record.url}`).toBe(false);
        expect(record.mimeType, `rendition type: ${record.url}`).toMatch(/^image\//);
        expect(record.cacheControl, `rendition cache-control: ${record.url}`).toContain(ONE_YEAR);
        expect(record.encodedDataLength, `rendition size: ${record.url}`).toBeLessThan(MAX_RENDITION_BYTES);
      }
      const renditions = new Set(first.map((record) => record.url));

      // Load 2: a new navigation to the same page; every portrait must come from the browser cache.
      records.clear();
      await page.goto(page.url(), { waitUntil: 'commit' });
      await waitForPortraits(page);
      await expect.poll(settled, { timeout: TIMEOUTS.slowPage }).toBe(true);

      const second = portraits();
      expect(second.length, 'the second load requested no portrait').toBeGreaterThan(0);
      expect(
        second.filter((record) => !fromCache(record)).map((record) => `${record.status} ${record.url}`),
        'portraits the second load fetched from the network'
      ).toEqual([]);
      expect(
        second.filter((record) => renditions.has(record.url)).length,
        'the second load requested none of the first load renditions'
      ).toBeGreaterThan(0);
    }
  );
});
