/**
 * The OIDC `state`: a compact JWS that names the tenant origin and the project a bank-ID flow started on, so a host that holds no flow cookie can check where the flow belongs and send the browser back there. See phase 272.
 *
 * The browser and the identity provider carry it, so it is attacker-controlled input until verified. It is signed with HS256 under a key derived from `IDENTITY_CALLBACK_SERVER_SECRET`, which every server that starts or relays a flow holds. This module reads no environment: callers pass the secret.
 */

import { createHash, createHmac, hkdfSync, randomBytes } from 'node:crypto';
import * as jose from 'jose';
import { isCanonicalUuid } from '#lib/utils/uuid.ts';

/** The claims a verified state carries. */
export type OidcStateClaims = {
  /** The bare origin of the tenant host the flow started on, such as `https://t.example.org`. */
  origin: string;
  /** The project the tenant host served, a canonical lower-case uuid. */
  projectId: string;
};

/** The answer of {@link verifyOidcState}. */
export type OidcStateVerification = { ok: true; claims: OidcStateClaims } | { ok: false };

/**
 * Sign a state for a flow starting on a tenant host.
 *
 * The payload is `{ v: 1, o: origin, p: projectId, f: flowId }`, the flow id a random 128-bit value in base64url, with `iat` and an `exp` 600 seconds later, signed HS256. The key is an HKDF-SHA256 subkey of the secret (salt `openvaa`, info `oidc-state/v1`), never the secret itself, so a value signed here can never stand in for the secret where the secret is the `identity-callback` function's credential, and the reverse.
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
 * @param options - `allowExpired` answers an authentic, well-formed state past its expiry like a current one instead of refusing it.
 * @returns The claims, or `{ ok: false }`.
 */
export async function verifyOidcState(
  secret: string,
  state: string,
  options: { allowExpired?: boolean } = {}
): Promise<OidcStateVerification> {
  if (!isUsableSecret(secret) || typeof state !== 'string' || state === '') return { ok: false };
  let payload: jose.JWTPayload;
  try {
    ({ payload } = await jose.jwtVerify(state, stateKey(secret), {
      algorithms: [ALGORITHM],
      requiredClaims: REQUIRED_CLAIMS
    }));
  } catch (error) {
    if (!(options.allowExpired && error instanceof jose.errors.JWTExpired)) return { ok: false };
    // `jose` checks the expiry only after the signature and the required claims, so the payload of this error is authentic.
    payload = error.payload;
  }
  const claims = readClaims(payload);
  return claims ? { ok: true, claims } : { ok: false };
}

/**
 * The PKCE code verifier (RFC 7636) of the flow a state belongs to, and its `S256` challenge.
 *
 * The verifier is derived from the state with a key of the server's secret, so the server keeps nothing between the two requests and nobody who sees the state, which travels through the browser's address, can compute it.
 * @param secret - `IDENTITY_CALLBACK_SERVER_SECRET`.
 * @param state - The flow's signed state.
 * @throws If the secret is unset or the state is empty.
 */
export function oidcPkcePair(secret: string, state: string): { codeVerifier: string; codeChallenge: string } {
  if (!isUsableSecret(secret))
    throw new Error('IDENTITY_CALLBACK_SERVER_SECRET is not set: a bank-ID flow cannot be started without it.');
  if (typeof state !== 'string' || state === '') throw new Error('A PKCE verifier needs the flow’s state.');
  const key = hkdfSync('sha256', secret, KEY_SALT, PKCE_KEY_INFO, 32);
  const codeVerifier = createHmac('sha256', new Uint8Array(key)).update(state).digest('base64url');
  return { codeVerifier, codeChallenge: createHash('sha256').update(codeVerifier).digest('base64url') };
}

/**
 * Whether a secret can key the state.
 * @param secret - The configured secret.
 * @returns `false` for a non-string, an empty string or whitespace only.
 */
function isUsableSecret(secret: unknown): secret is string {
  return typeof secret === 'string' && secret.trim() !== '';
}

/**
 * Whether a value is a bare http or https origin: a scheme, a host and an optional port, and nothing else.
 * @param value - The value, of any type.
 * @returns `true` when the value equals the origin the URL parser derives from it.
 */
export function isBareOrigin(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (url.protocol === 'https:' || url.protocol === 'http:') && url.origin === value;
}

const ALGORITHM = 'HS256';

/** How long a state is valid, equal to the flow cookies' lifetime. */
const STATE_LIFETIME_SECONDS = 600;

/**
 * The HMAC key for a secret.
 * @param secret - The non-empty secret.
 * @returns A 32-byte HKDF-SHA256 subkey.
 */
function stateKey(secret: string): Uint8Array {
  return new Uint8Array(hkdfSync('sha256', secret, KEY_SALT, KEY_INFO, 32));
}

/** The HKDF salt and info that separate the state's key from every other use of the secret. */
const KEY_SALT = 'openvaa';
const KEY_INFO = 'oidc-state/v1';
const PKCE_KEY_INFO = 'oidc-pkce/v1';

const REQUIRED_CLAIMS = ['v', 'o', 'p', 'f', 'iat', 'exp'];

/**
 * Read and check the claims of a verified payload.
 * @param payload - The payload whose signature has been verified.
 * @returns The claims, or `undefined` when any is missing or malformed.
 */
function readClaims(payload: jose.JWTPayload): OidcStateClaims | undefined {
  const { v, o, p, f } = payload;
  if (v !== 1 || !isBareOrigin(o) || !isCanonicalUuid(p) || typeof f !== 'string' || !FLOW_ID.test(f)) return undefined;
  return { origin: o, projectId: p };
}

/** A flow id: 16 random bytes in unpadded base64url. */
const FLOW_ID = /^[A-Za-z0-9_-]{22}$/;
