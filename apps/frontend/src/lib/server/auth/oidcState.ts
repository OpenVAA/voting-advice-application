/**
 * The OIDC `state`: a compact JWS that names the tenant origin and the project a bank-ID flow started on, so a host that holds no flow cookie can check where the flow belongs and send the browser back there. See phase 272.
 *
 * The browser and the identity provider carry it, so it is attacker-controlled input until verified. It is signed with HS256 under a key derived from `IDENTITY_CALLBACK_SERVER_SECRET`, which every server that starts or relays a flow holds. This module reads no environment: callers pass the secret.
 */

import { hkdfSync, randomBytes } from 'node:crypto';
import * as jose from 'jose';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';

/** The claims a verified state carries. */
export type OidcStateClaims = {
  /** The bare origin of the tenant host the flow started on, such as `https://t.example.org`. */
  origin: string;
  /** The project the tenant host served, a canonical lower-case uuid. */
  projectId: string;
  /** A random 128-bit value in base64url, unique to the flow. */
  flowId: string;
};

/** The answer of {@link verifyOidcState}. */
export type OidcStateVerification = { ok: true; claims: OidcStateClaims; expired: boolean } | { ok: false };

/** How long a state is valid, equal to the flow cookies' lifetime. */
const STATE_LIFETIME_SECONDS = 600;

/** The HKDF salt and info that separate the state's key from every other use of the secret. */
const KEY_SALT = 'openvaa';
const KEY_INFO = 'oidc-state/v1';

const ALGORITHM = 'HS256';

/** A flow id: 16 random bytes in unpadded base64url. */
const FLOW_ID = /^[A-Za-z0-9_-]{22}$/;

const REQUIRED_CLAIMS = ['v', 'o', 'p', 'f', 'iat', 'exp'];

/**
 * Sign a state for a flow starting on a tenant host.
 *
 * The payload is `{ v: 1, o: origin, p: projectId, f: flowId }` with `iat` and an `exp` 600 seconds later, signed HS256. The key is an HKDF-SHA256 subkey of the secret (salt `openvaa`, info `oidc-state/v1`), never the secret itself, so a value signed here can never stand in for the secret where the secret is the `identity-callback` function's credential, and the reverse.
 * @param secret - `IDENTITY_CALLBACK_SERVER_SECRET`.
 * @param claims - The tenant's bare origin and its project's canonical uuid.
 * @returns The compact JWS.
 * @throws When the secret is empty or whitespace only (the error names the variable, never a value), or when the claims are not a bare http(s) origin and a canonical uuid.
 */
export async function signOidcState(secret: string, claims: { origin: string; projectId: string }): Promise<string> {
  if (!isUsableSecret(secret))
    throw new Error('IDENTITY_CALLBACK_SERVER_SECRET is not set: a bank-ID flow cannot be started without it.');
  if (!isBareOrigin(claims.origin)) throw new Error('The OIDC state origin must be a bare http or https origin.');
  if (!isCanonicalUuid(claims.projectId)) throw new Error('The OIDC state project must be a canonical uuid.');
  return new jose.SignJWT({ v: 1, o: claims.origin, p: claims.projectId, f: randomBytes(16).toString('base64url') })
    .setProtectedHeader({ alg: ALGORITHM })
    .setIssuedAt()
    .setExpirationTime(`${STATE_LIFETIME_SECONDS}s`)
    .sign(stateKey(secret));
}

/**
 * Verify a state signed by {@link signOidcState} with the same secret.
 *
 * Only HS256 under the derived key is accepted; every claim must be present and well formed: `v` is 1, `o` a bare http(s) origin without credentials, path, query or fragment, `p` a canonical lower-case uuid and `f` a flow id. An empty or whitespace-only secret verifies nothing, because a key derived from the empty string is public.
 * @param secret - `IDENTITY_CALLBACK_SERVER_SECRET`.
 * @param state - The state as the request carries it.
 * @param options - `allowExpired` answers an authentic, well-formed state past its expiry as `{ ok: true, expired: true }` instead of refusing it.
 * @returns The claims and whether the state has expired, or `{ ok: false }`.
 */
export async function verifyOidcState(
  secret: string,
  state: string,
  options: { allowExpired?: boolean } = {}
): Promise<OidcStateVerification> {
  if (!isUsableSecret(secret) || typeof state !== 'string' || state === '') return { ok: false };
  const key = stateKey(secret);
  const verifyOptions: jose.JWTVerifyOptions = { algorithms: ['HS256'], requiredClaims: REQUIRED_CLAIMS };
  let payload: jose.JWTPayload;
  let expired = false;
  try {
    ({ payload } = await jose.jwtVerify(state, key, verifyOptions));
  } catch (error) {
    if (!(options.allowExpired && error instanceof jose.errors.JWTExpired)) return { ok: false };
    // The signature is verified again, at the moment the state was issued, so an expired state is answered only when it is authentic.
    const issuedAt = error.payload.iat;
    if (typeof issuedAt !== 'number') return { ok: false };
    try {
      ({ payload } = await jose.jwtVerify(state, key, { ...verifyOptions, currentDate: new Date(issuedAt * 1000) }));
    } catch {
      return { ok: false };
    }
    expired = true;
  }
  const claims = readClaims(payload);
  return claims ? { ok: true, claims, expired } : { ok: false };
}

/**
 * The HMAC key for a secret.
 * @param secret - The non-empty secret.
 * @returns A 32-byte HKDF-SHA256 subkey.
 */
function stateKey(secret: string): Uint8Array {
  return new Uint8Array(hkdfSync('sha256', secret, KEY_SALT, KEY_INFO, 32));
}

/**
 * Read and check the claims of a verified payload.
 * @param payload - The payload whose signature has been verified.
 * @returns The claims, or `undefined` when any is missing or malformed.
 */
function readClaims(payload: jose.JWTPayload): OidcStateClaims | undefined {
  const { v, o, p, f } = payload;
  if (v !== 1 || !isBareOrigin(o) || !isCanonicalUuid(p) || typeof f !== 'string' || !FLOW_ID.test(f)) return undefined;
  return { origin: o, projectId: p, flowId: f };
}

/**
 * Whether a value is a bare http or https origin: a scheme, a host and an optional port, and nothing else.
 * @param value - The value, of any type.
 * @returns `true` when the value equals the origin the URL parser derives from it.
 */
function isBareOrigin(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (url.protocol === 'https:' || url.protocol === 'http:') && url.origin === value;
}

/**
 * Whether a secret can key the state.
 * @param secret - The configured secret.
 * @returns `false` for a non-string, an empty string or whitespace only.
 */
function isUsableSecret(secret: unknown): secret is string {
  return typeof secret === 'string' && secret.trim() !== '';
}
