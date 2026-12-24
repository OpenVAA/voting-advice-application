/**
 * Post one JSON body to a same-origin path and forget it.
 *
 * - The request uses `keepalive`, so it can outlive the page it was sent from. Unfinished keepalive requests of a page share a 64 KiB budget, so a caller keeps its body capped.
 * - Cookies are left out, so a signed-in user's session never reaches the endpoint.
 * - A lost send is lost: a rejection or a synchronous throw is swallowed, nothing is awaited and nothing is logged.
 *
 * @param path - The same-origin path posted to.
 * @param body - The serialised JSON body.
 */
export function postKeepalive(path: string, body: string): void {
  try {
    fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
      credentials: 'omit'
    }).catch(() => undefined);
  } catch {
    // A fetch that throws before it returns a promise is dropped like a rejected one.
  }
}
