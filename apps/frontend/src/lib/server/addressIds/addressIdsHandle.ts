/**
 * The server's request-scoped store of the short ids read for a request. Importing this module installs it into `#lib/routes/addressIds.ts`.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { AddressIds, overwriteServerAddressIdsStorage } from '#lib/routes/addressIds.ts';
import type { Handle } from '@sveltejs/kit/hooks';

const storage = new AsyncLocalStorage<AddressIds>();
overwriteServerAddressIdsStorage(storage);

/** Runs the rest of a request with short ids of its own, so that no address holds a short id read for another project. */
export function addressIdsHandle({ event, resolve }: Parameters<Handle>[0]): ReturnType<Handle> {
  return storage.run(new AddressIds(), () => resolve(event));
}
