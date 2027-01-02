import { createHmac } from 'node:crypto';

/**
 * The HMAC-SHA-256 of a message, in base64url.
 * @param secret - The key.
 * @param message - The text the code is made of. Each use has its own text, so that a value made for one is not accepted by another.
 */
export function hmacBase64Url(secret: string, message: string): string {
  return createHmac('sha256', secret).update(message).digest('base64url');
}
