import { createHmac } from 'node:crypto';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const STEP_MS = 30_000;

/**
 * The six-digit code an authenticator app shows for a secret (RFC 6238, SHA-1, 30-second steps).
 *
 * @param secret - The factor's secret in base32, as the set-up shows it. A credential: it goes into no log, title or assertion.
 * @param at - The time the code is for, in milliseconds.
 */
export function totpCode(secret: string, at: number = Date.now()): string {
  const bits = [...secret.replace(/[\s=]/g, '').toUpperCase()]
    .map((char) => BASE32.indexOf(char).toString(2).padStart(5, '0'))
    .join('');
  const key = Buffer.from(bits.match(/.{8}/g)?.map((byte) => parseInt(byte, 2)) ?? []);
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / STEP_MS)));
  const digest = createHmac('sha1', key).update(counter).digest();
  const offset = digest[digest.length - 1] & 0xf;
  return ((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).toString().padStart(6, '0');
}

/** The milliseconds until the code changes. */
export function untilNextTotpCode(at: number = Date.now()): number {
  return STEP_MS - (at % STEP_MS);
}
