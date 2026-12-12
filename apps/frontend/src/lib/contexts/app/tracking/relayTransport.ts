/**
 * The one network call of the tracking path: a batch body posted to the same-origin relay.
 */
import { RELAY_PATH } from '#lib/analytics/constants.ts';
import { postKeepalive } from '#lib/utils/postKeepalive.ts';

/**
 * Send one batch body to the relay with {@link postKeepalive} and forget it. A flush makes exactly one call with a capped body, so the page's keepalive budget is never exceeded.
 *
 * @param body - The serialised batch.
 */
export function sendBatch(body: string): void {
  postKeepalive(RELAY_PATH, body);
}
