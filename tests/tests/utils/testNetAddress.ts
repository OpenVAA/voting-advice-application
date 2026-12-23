/**
 * A random address of the RFC 5737 TEST-NET-3 range (203.0.113.0/24), which is reserved for documentation and so never a real client's. Sent as `cf-connecting-ip`, a fresh one for each request puts that request in a rate-limit bucket of its own.
 *
 * The local gateway forwards a client-sent `cf-connecting-ip` and the seed sets `private.deployment_settings.behind_cloudflare`, so the database buckets by it.
 *
 * @returns The address.
 */
export function testNetAddress(): string {
  return `203.0.113.${Math.floor(Math.random() * 254) + 1}`;
}
