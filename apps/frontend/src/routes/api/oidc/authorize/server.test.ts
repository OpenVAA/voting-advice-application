/**
 * OIDC Authorize endpoint tests.
 *
 * Tests the POST handler that starts the identity provider's flow: it checks the entity type the body names against the project's registration matrix, builds the redirect from its own origin, builds the authorization URL through the active identity provider, and sets the flow's cookies — the provider's own bindings and the type cookie.
 *
 * `#lib/api/dataProvider` is replaced, so no Supabase client is built: `createDataProvider` answers a provider whose `getAppSettings` each case controls. The matrix functions are the real ones, and the function the registration screen reads its types from is wrapped in a spy that calls through, so a case can show the endpoint asks that same function.
 *
 * For Idura: verifies the JAR (JWT Authorization Request) is correctly signed with RS256, contains the required payload fields, and is verifiable with the signing public key.
 *
 * @vitest-environment node
 */

import { log } from '@openvaa/app-shared';
import * as jose from 'jose';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { iduraProvider } from '#lib/api/utils/auth/providers/idura.ts';
import { identityProviderEntityType } from '#lib/contestant/utils/registrationOffer.ts';
import { COOKIE } from '#lib/cookies/index.ts';
import { verifyOidcState } from '#lib/server/auth/oidcState.ts';
import { POST } from './+server';
import type { RegistrationMode } from '@openvaa/app-shared';
import type * as RegistrationOfferModule from '#lib/contestant/utils/registrationOffer.ts';
import type * as ResolutionModule from '#lib/server/project/resolution.ts';
import type { ProjectResolutionConfig } from '#lib/server/project/resolution.ts';

// Use vi.hoisted for dynamic mock state (signing keys injected in beforeAll)
const {
  mockServerConstants,
  mockPublicConstants,
  resolution,
  createDataProvider,
  createSupabaseAnonClient,
  getAppSettings
} = vi.hoisted(() => ({
  mockServerConstants: {
    IDENTITY_CALLBACK_SERVER_SECRET: 'test-server-secret',
    IDURA_SIGNING_JWKS: '[]',
    IDURA_SIGNING_KEY_KID: 'test-signing-kid',
    IDURA_DOMAIN: 'test.idura.broker',
    IDENTITY_PROVIDER_DECRYPTION_JWKS: '[]',
    IDENTITY_PROVIDER_JWKS_URI: 'https://test.idura.broker/.well-known/jwks',
    IDENTITY_PROVIDER_ISSUER: 'https://test.idura.broker',
    LLM_OPENAI_API_KEY: ''
  },
  mockPublicConstants: {
    PUBLIC_IDENTITY_PROVIDER_CLIENT_ID: 'test-client-id',
    PUBLIC_IDENTITY_PROVIDER_TYPE: 'idura-ftn',
    PUBLIC_DEBUG: false,
    PUBLIC_SUPABASE_URL: 'http://localhost:54321',
    PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'test-publishable-key'
  },
  resolution: { current: undefined as unknown },
  createDataProvider: vi.fn(),
  createSupabaseAnonClient: vi.fn(),
  getAppSettings: vi.fn()
}));

// Mock env modules before importing modules that depend on them
vi.mock('#lib/utils/publicEnv.ts', () => ({ env: {} }));
vi.mock('#lib/server/privateEnv.ts', () => ({ env: {} }));

// Mock constants modules directly for dynamic value injection
vi.mock('#lib/server/constants.ts', () => ({
  get constants() {
    return mockServerConstants;
  }
}));

vi.mock('#lib/utils/constants.ts', () => ({
  get constants() {
    return mockPublicConstants;
  }
}));

vi.mock('#lib/api/dataProvider.ts', () => ({ createDataProvider, createSupabaseAnonClient }));

vi.mock('#lib/server/project/resolution.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof ResolutionModule>();
  return { ...actual, projectResolution: () => resolution.current };
});

vi.mock('#lib/contestant/utils/registrationOffer.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof RegistrationOfferModule>();
  return { ...actual, identityProviderEntityType: vi.fn(actual.identityProviderEntityType) };
});

/** The origin every request of this file is made on. */
const ORIGIN = 'http://localhost:5173';

/** The project every request of this file names unless a case says otherwise. */
const PROJECT_ID = '00000000-0000-0000-0000-000000000001';

/** The server secret the state is signed with. */
const SECRET = 'test-server-secret';

/** A `single`-mode deployment serving this file's project. */
const SINGLE_MODE: ProjectResolutionConfig = { mode: 'single', pinnedProjectId: PROJECT_ID };

/** A `host`-mode deployment whose central host is `admin.zone`. */
const HOST_MODE: ProjectResolutionConfig = { mode: 'host', deploymentHosts: new Set(['admin.zone', 'other.zone']) };

/** A tenant's project in `host` mode. */
const TENANT_PROJECT_ID = '0b4f6a1e-2c3d-4e5f-8a9b-0c1d2e3f4a5b';

/** The redirect the endpoint must give the provider: its own origin and the callback's path. */
const CALLBACK = `${ORIGIN}/api/oidc/callback`;

/** The flow cookies' attributes. */
const FLOW_COOKIE_OPTIONS = { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 600 };

type Matrix = { candidate?: Array<RegistrationMode>; organization?: Array<RegistrationMode> };

/** Settings as a data provider returns them, serving the types the matrix has a row for, each with its row's modes. */
function settingsFor(matrix: Matrix) {
  const servedEntityTypes: { [TType in keyof Matrix]?: { registrationModes: Array<RegistrationMode> } } = {};
  for (const [entityType, registrationModes] of Object.entries(matrix) as Array<
    [keyof Matrix, Array<RegistrationMode>]
  >) {
    servedEntityTypes[entityType] = { registrationModes };
  }
  return { contestantApp: { servedEntityTypes } };
}

const CANDIDATES_ONLY = settingsFor({ candidate: ['identity_provider'], organization: ['email'] });
const BOTH_TYPES = settingsFor({ candidate: ['identity_provider'], organization: ['identity_provider'] });
const ORGANIZATIONS_ONLY = settingsFor({ candidate: ['email'], organization: ['identity_provider'] });
const NONE = settingsFor({ candidate: ['email', 'code'] });
const ORGANIZATION_NOT_SERVED = settingsFor({ candidate: ['email'] });

type MockEvent = Parameters<typeof POST>[0] & {
  cookies: { set: ReturnType<typeof vi.fn> };
};

/**
 * Build a mock RequestEvent for the POST handler.
 * @param body - The JSON body, or a raw string sent as it is.
 * @param currentLocale - The locale the request was resolved to.
 * @param options.origin - The origin the request was made on.
 * @param options.projectId - The request's project, `null` for a request that names none.
 */
function createMockRequestEvent(
  body: Record<string, unknown> | string,
  currentLocale = 'en',
  { origin = ORIGIN, projectId = PROJECT_ID }: { origin?: string; projectId?: string | null } = {}
): MockEvent {
  return {
    locals: { currentLocale, projectId: projectId ?? undefined },
    url: new URL(`${origin}/api/oidc/authorize`),
    fetch: vi.fn(),
    request: new Request(`${origin}/api/oidc/authorize`, {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
      headers: { 'Content-Type': 'application/json' }
    }),
    cookies: {
      set: vi.fn(),
      get: vi.fn(),
      delete: vi.fn(),
      getAll: vi.fn(() => []),
      serialize: vi.fn()
    }
  } as unknown as MockEvent;
}

/** The value a cookie was set to, or `undefined` when it was not set. */
function cookieSet(event: MockEvent, name: string): string | undefined {
  const call = event.cookies.set.mock.calls.find(([setName]) => setName === name);
  return call?.[1];
}

/** The redirect URI the JAR of an Idura authorize URL carries. */
function jarRedirectUri(authorizeUrl: string): unknown {
  return jose.decodeJwt(new URL(authorizeUrl).searchParams.get('request')!).redirect_uri;
}

/** The state the JAR of an Idura authorize URL carries. */
function jarState(authorizeUrl: string): unknown {
  return jose.decodeJwt(new URL(authorizeUrl).searchParams.get('request')!).state;
}

describe('POST /api/oidc/authorize', () => {
  let signingPublicKey: CryptoKey;

  beforeAll(async () => {
    // Generate RS256 signing key pair for Idura JAR construction
    const { privateKey, publicKey } = await jose.generateKeyPair('RS256', { extractable: true });
    signingPublicKey = publicKey;

    const jwk = {
      ...(await jose.exportJWK(privateKey)),
      kid: 'test-signing-kid',
      alg: 'RS256'
    };
    mockServerConstants.IDURA_SIGNING_JWKS = JSON.stringify([jwk]);
  });

  beforeEach(() => {
    mockPublicConstants.PUBLIC_IDENTITY_PROVIDER_TYPE = 'idura-ftn';
    mockServerConstants.IDURA_DOMAIN = 'test.idura.broker';
    mockServerConstants.IDENTITY_CALLBACK_SERVER_SECRET = SECRET;
    resolution.current = SINGLE_MODE;
    createSupabaseAnonClient.mockReturnValue({ marker: 'anonymous client' });
    createDataProvider.mockReturnValue({ getAppSettings });
    getAppSettings.mockResolvedValue(CANDIDATES_ONLY);
    vi.spyOn(log, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetAllMocks();
  });

  describe('Idura', () => {
    it('returns 200 with an authorizeUrl in the response', async () => {
      const event = createMockRequestEvent({ entityType: 'candidate' });
      const response = await POST(event);

      expect(response.status).toBe(200);

      const data = await response.json();
      // ONE non-blind assertion rather than a toBeDefined + typeof pair, which is null-blind: `data` crosses a JSON boundary (response.json()), so `authorizeUrl` could plausibly arrive `null` there.
      expect(data.authorizeUrl, 'authorize response is missing authorizeUrl').toEqual(expect.any(String));
    });

    it('authorizeUrl contains client_id query parameter', async () => {
      const response = await POST(createMockRequestEvent({ entityType: 'candidate' }));
      const { authorizeUrl } = await response.json();

      expect(authorizeUrl).toContain('client_id=test-client-id');
    });

    it('authorizeUrl contains a signed JWT request parameter', async () => {
      const response = await POST(createMockRequestEvent({ entityType: 'candidate' }));
      const { authorizeUrl } = await response.json();

      const requestParam = new URL(authorizeUrl).searchParams.get('request');
      expect(requestParam, "authorize URL is missing the 'request' (JAR) parameter").toEqual(
        expect.stringMatching(/^[\w-]+\.[\w-]+\.[\w-]+$/)
      );
    });

    it('JAR is signed with RS256 algorithm', async () => {
      const response = await POST(createMockRequestEvent({ entityType: 'candidate' }));
      const { authorizeUrl } = await response.json();

      const header = jose.decodeProtectedHeader(new URL(authorizeUrl).searchParams.get('request')!);
      expect(header.alg).toBe('RS256');
    });

    it('JAR payload contains required OIDC fields', async () => {
      const response = await POST(createMockRequestEvent({ entityType: 'candidate' }));
      const { authorizeUrl } = await response.json();

      const payload = jose.decodeJwt(new URL(authorizeUrl).searchParams.get('request')!);
      expect(payload.response_type).toBe('code');
      expect(payload.response_mode).toBe('query');
      expect(payload.client_id).toBe('test-client-id');
      expect(payload.redirect_uri).toBe(CALLBACK);
      expect(payload.scope).toBe('openid profile');
      expect(payload.iss).toBe('test-client-id');
      expect(payload.aud).toBe('https://test.idura.broker');
      expect(payload.state).toBeDefined();
      expect(payload.nonce).toBeDefined();
    });

    it('JAR signature is verifiable with the signing public key', async () => {
      const response = await POST(createMockRequestEvent({ entityType: 'candidate' }));
      const { authorizeUrl } = await response.json();

      // Should not throw -- signature is valid
      const { payload } = await jose.jwtVerify(new URL(authorizeUrl).searchParams.get('request')!, signingPublicKey);
      expect(payload.client_id).toBe('test-client-id');
    });

    it('sets the oidc_state and oidc_nonce cookies with the flow attributes', async () => {
      const event = createMockRequestEvent({ entityType: 'candidate' });
      await POST(event);

      expect(event.cookies.set).toHaveBeenCalledWith(COOKIE.oidcState, expect.any(String), FLOW_COOKIE_OPTIONS);
      expect(event.cookies.set).toHaveBeenCalledWith(COOKIE.oidcNonce, expect.any(String), FLOW_COOKIE_OPTIONS);
    });

    it('gives the provider its own origin and the callback path, whatever redirect the body names', async () => {
      const response = await POST(
        createMockRequestEvent({ entityType: 'candidate', redirectUri: 'https://attacker.example/steal' })
      );
      const { authorizeUrl } = await response.json();
      expect(jarRedirectUri(authorizeUrl)).toBe(CALLBACK);
    });

    it('gives the provider the callback on the origin the request was made on, and reads the request’s project', async () => {
      const event = createMockRequestEvent({ entityType: 'candidate' }, 'en', {
        origin: 'https://t1.vaalit.example',
        projectId: TENANT_PROJECT_ID
      });
      const { authorizeUrl } = await (await POST(event)).json();

      expect(jarRedirectUri(authorizeUrl)).toBe('https://t1.vaalit.example/api/oidc/callback');
      expect(createDataProvider).toHaveBeenCalledWith(expect.objectContaining({ projectId: TENANT_PROJECT_ID }));
    });

    it.each([
      ['a registration', { entityType: 'candidate' }],
      ['a sign-in', { intent: 'sign_in' }]
    ])(
      'answers 404 for %s on a request that names no project, building no adapter and setting no cookie',
      async (_kind, body) => {
        const event = createMockRequestEvent(body, 'en', { projectId: null });

        await expect(POST(event)).rejects.toMatchObject({ status: 404 });
        expect(createDataProvider).not.toHaveBeenCalled();
        expect(event.cookies.set).not.toHaveBeenCalled();
      }
    );

    it('asks the provider for the locale the request was resolved to, as ui_locales in the JAR', async () => {
      const response = await POST(createMockRequestEvent({ entityType: 'candidate' }, 'fi'));
      const { authorizeUrl } = await response.json();
      expect(jose.decodeJwt(new URL(authorizeUrl).searchParams.get('request')!).ui_locales).toBe('fi');
    });
  });

  describe('the entity type', () => {
    it('sets the type cookie to an allowed type with the flow attributes, beside the flow cookies', async () => {
      const event = createMockRequestEvent({ entityType: 'candidate' });
      const response = await POST(event);

      expect(response.status).toBe(200);
      expect(event.cookies.set).toHaveBeenCalledWith(COOKIE.oidcEntityType, 'candidate', FLOW_COOKIE_OPTIONS);
      expect(cookieSet(event, COOKIE.oidcState)).toEqual(expect.any(String));
    });

    it("records the request's locale in the locale cookie with the flow attributes, so the callback lands in it", async () => {
      const event = createMockRequestEvent({ entityType: 'candidate' }, 'fi');
      const response = await POST(event);

      expect(response.status).toBe(200);
      expect(event.cookies.set).toHaveBeenCalledWith(COOKIE.oidcLocale, 'fi', FLOW_COOKIE_OPTIONS);
    });

    it('accepts an allowed organization', async () => {
      getAppSettings.mockResolvedValue(ORGANIZATIONS_ONLY);
      const event = createMockRequestEvent({ entityType: 'organization' });
      const response = await POST(event);
      expect(response.status).toBe(200);
      expect(cookieSet(event, COOKIE.oidcEntityType)).toBe('organization');
    });

    it.each<[string, Record<string, unknown>, ReturnType<typeof settingsFor>]>([
      ['a type the matrix forbids', { entityType: 'organization' }, CANDIDATES_ONLY],
      ['a type the project does not serve', { entityType: 'organization' }, ORGANIZATION_NOT_SERVED],
      ['an unknown type', { entityType: 'alliance' }, CANDIDATES_ONLY],
      ['an inherited name', { entityType: 'constructor' }, CANDIDATES_ONLY],
      ['a type that is not a string', { entityType: 1 }, CANDIDATES_ONLY],
      ['a null type', { entityType: null }, CANDIDATES_ONLY],
      ['an absent type where no served type allows the mode', {}, NONE],
      ['an absent type where several served types allow the mode', {}, BOTH_TYPES]
    ])('refuses %s with 403 mode_not_allowed and sets no cookie', async (_name, body, settings) => {
      getAppSettings.mockResolvedValue(settings);
      const event = createMockRequestEvent(body);
      const response = await POST(event);

      expect(response.status).toBe(403);
      expect(await response.json()).toEqual({ error: 'mode_not_allowed' });
      expect(event.cookies.set).not.toHaveBeenCalled();
    });

    it.each<[string, ReturnType<typeof settingsFor>, string]>([
      ['candidates alone', CANDIDATES_ONLY, 'candidate'],
      ['organizations alone', ORGANIZATIONS_ONLY, 'organization']
    ])('takes an absent type as the one served type that allows the mode, for %s', async (_name, settings, type) => {
      getAppSettings.mockResolvedValue(settings);
      const event = createMockRequestEvent({});
      const response = await POST(event);
      expect(response.status).toBe(200);
      expect(cookieSet(event, COOKIE.oidcEntityType)).toBe(type);
    });

    it('asks the shared function over the registration screen’s list of types, with the settings it read and the named type', async () => {
      getAppSettings.mockResolvedValue(BOTH_TYPES);
      const event = createMockRequestEvent({ entityType: 'organization' });
      const response = await POST(event);

      expect(response.status).toBe(200);
      expect(vi.mocked(identityProviderEntityType).mock.calls).toEqual([[BOTH_TYPES, 'organization']]);
      expect(cookieSet(event, COOKIE.oidcEntityType)).toBe('organization');
    });

    it.each(['candidate', 'organization'])(
      'refuses %s with 403 mode_not_allowed while answers are locked, and sets no cookie',
      async (entityType) => {
        getAppSettings.mockResolvedValue({ ...BOTH_TYPES, access: { contestantEditing: 'locked' } });
        const event = createMockRequestEvent({ entityType });
        const response = await POST(event);

        expect(response.status).toBe(403);
        expect(await response.json()).toEqual({ error: 'mode_not_allowed' });
        expect(event.cookies.set).not.toHaveBeenCalled();
      }
    );

    it('answers a failed settings read with 503 unavailable and sets no cookie', async () => {
      getAppSettings.mockRejectedValue(new Error('connection refused'));
      const event = createMockRequestEvent({ entityType: 'candidate' });
      const response = await POST(event);

      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: 'unavailable' });
      expect(event.cookies.set).not.toHaveBeenCalled();
    });

    it('reads the settings through a data provider on an anonymous client and the request fetch', async () => {
      const event = createMockRequestEvent({ entityType: 'candidate' });
      await POST(event);
      expect(createSupabaseAnonClient).toHaveBeenCalledWith({ fetch: event.fetch });
      expect(createDataProvider).toHaveBeenCalledWith({
        fetch: event.fetch,
        client: { marker: 'anonymous client' },
        projectId: PROJECT_ID
      });
    });

    it('returns 400 for a body that is not JSON, and sets no cookie', async () => {
      const event = createMockRequestEvent('not json');
      // Assert the STATUS, not merely that something was thrown: a bare rejection matcher is also satisfied by the 500 the endpoint's own catch arm would return if it swallowed the 400 instead of re-throwing it. `toMatchObject` because kit's HttpError is not an Error subclass.
      await expect(POST(event)).rejects.toMatchObject({ status: 400 });
      expect(event.cookies.set).not.toHaveBeenCalled();
    });
  });

  describe('a sign-in', () => {
    /** Whether a cookie was deleted for every path. */
    function cookieDeleted(event: MockEvent, name: string): boolean {
      return vi
        .mocked(event.cookies.delete)
        .mock.calls.some(([deleted, options]) => deleted === name && (options as { path?: string })?.path === '/');
    }

    it('starts the flow without reading the settings or deciding a type, and sets the intent cookie', async () => {
      const event = createMockRequestEvent({ intent: 'sign_in' });
      const response = await POST(event);

      expect(response.status).toBe(200);
      expect((await response.json()).authorizeUrl).toEqual(expect.any(String));
      expect(getAppSettings).not.toHaveBeenCalled();
      expect(identityProviderEntityType).not.toHaveBeenCalled();
      expect(event.cookies.set).toHaveBeenCalledWith(COOKIE.oidcIntent, 'sign_in', FLOW_COOKIE_OPTIONS);
      expect(cookieSet(event, COOKIE.oidcEntityType)).toBeUndefined();
      expect(cookieDeleted(event, COOKIE.oidcEntityType)).toBe(true);
      expect(cookieSet(event, COOKIE.oidcState)).toEqual(expect.any(String));
      expect(cookieSet(event, COOKIE.oidcLocale)).toBe('en');
    });

    it.each<[string, ReturnType<typeof settingsFor>]>([
      [
        'answers are locked',
        { ...BOTH_TYPES, access: { contestantEditing: 'locked' } } as ReturnType<typeof settingsFor>
      ],
      ['no served type allows the provider', NONE]
    ])('is started while %s', async (_name, settings) => {
      getAppSettings.mockResolvedValue(settings);
      const response = await POST(createMockRequestEvent({ intent: 'sign_in' }));
      expect(response.status).toBe(200);
    });

    it('ignores an entity type the body names beside it', async () => {
      const event = createMockRequestEvent({ intent: 'sign_in', entityType: 'organization' });
      const response = await POST(event);
      expect(response.status).toBe(200);
      expect(cookieSet(event, COOKIE.oidcEntityType)).toBeUndefined();
    });

    it('removes the intent cookie a registration finds', async () => {
      const event = createMockRequestEvent({ entityType: 'candidate' });
      await POST(event);
      expect(cookieSet(event, COOKIE.oidcIntent)).toBeUndefined();
      expect(cookieDeleted(event, COOKIE.oidcIntent)).toBe(true);
    });

    it.each([['register'], ['SIGN_IN'], [''], [null], [1], [['sign_in']]])(
      'answers 400 for the intent %j, and sets no cookie',
      async (intent) => {
        const event = createMockRequestEvent({ intent, entityType: 'candidate' });
        await expect(POST(event)).rejects.toMatchObject({ status: 400 });
        expect(event.cookies.set).not.toHaveBeenCalled();
      }
    );
  });

  describe('the signed state', () => {
    it('stores the JAR’s state in the state cookie, with the flow attributes and no domain', async () => {
      const event = createMockRequestEvent({ entityType: 'candidate' });
      const { authorizeUrl } = await (await POST(event)).json();

      const state = cookieSet(event, COOKIE.oidcState);
      expect(state).toEqual(expect.any(String));
      expect(jarState(authorizeUrl)).toBe(state);
      const [, , options] = event.cookies.set.mock.calls.find(([name]) => name === COOKIE.oidcState)!;
      expect(options).toEqual(FLOW_COOKIE_OPTIONS);
      expect(options).not.toHaveProperty('domain');
    });

    it('signs the state with the server secret for the request’s origin and project', async () => {
      const event = createMockRequestEvent({ entityType: 'candidate' });
      await POST(event);

      const verified = await verifyOidcState(SECRET, cookieSet(event, COOKIE.oidcState)!);
      expect(verified).toMatchObject({ ok: true, expired: false, claims: { origin: ORIGIN, projectId: PROJECT_ID } });
      expect(await verifyOidcState('another-secret', cookieSet(event, COOKIE.oidcState)!)).toEqual({ ok: false });
    });

    it('signs a sign-in’s state the same way', async () => {
      const event = createMockRequestEvent({ intent: 'sign_in' });
      await POST(event);

      expect(await verifyOidcState(SECRET, cookieSet(event, COOKIE.oidcState)!)).toMatchObject({
        ok: true,
        claims: { origin: ORIGIN, projectId: PROJECT_ID }
      });
    });

    it('starts two requests with two different states', async () => {
      const first = createMockRequestEvent({ entityType: 'candidate' });
      const second = createMockRequestEvent({ entityType: 'candidate' });
      await POST(first);
      await POST(second);

      expect(cookieSet(first, COOKIE.oidcState)).not.toBe(cookieSet(second, COOKIE.oidcState));
    });

    it.each([
      ['empty', ''],
      ['whitespace', '   ']
    ])('answers 500 with a %s server secret, setting no cookie and building no URL', async (_name, secret) => {
      mockServerConstants.IDENTITY_CALLBACK_SERVER_SECRET = secret;
      const getAuthorizeUrl = vi.spyOn(iduraProvider, 'getAuthorizeUrl');
      const event = createMockRequestEvent({ entityType: 'candidate' });

      await expect(POST(event)).rejects.toMatchObject({ status: 500 });
      expect(event.cookies.set).not.toHaveBeenCalled();
      expect(getAuthorizeUrl).not.toHaveBeenCalled();
    });

    it('answers 500 and sets no cookie when the project-resolution configuration is unusable', async () => {
      resolution.current = { mode: 'unusable', variables: ['PROJECT_RESOLUTION'], message: 'unusable' };
      const event = createMockRequestEvent({ entityType: 'candidate' });

      await expect(POST(event)).rejects.toMatchObject({ status: 500 });
      expect(event.cookies.set).not.toHaveBeenCalled();
    });
  });

  describe('host mode', () => {
    beforeEach(() => {
      resolution.current = HOST_MODE;
    });

    it('names the central host’s callback as the redirect, and signs the tenant’s own origin and project', async () => {
      const event = createMockRequestEvent({ entityType: 'candidate' }, 'en', {
        origin: 'https://t1.zone',
        projectId: TENANT_PROJECT_ID
      });
      const { authorizeUrl } = await (await POST(event)).json();

      expect(jarRedirectUri(authorizeUrl)).toBe('https://admin.zone/api/oidc/central-callback');
      const state = cookieSet(event, COOKIE.oidcState)!;
      expect(jarState(authorizeUrl)).toBe(state);
      expect(await verifyOidcState(SECRET, state)).toMatchObject({
        ok: true,
        claims: { origin: 'https://t1.zone', projectId: TENANT_PROJECT_ID }
      });
    });

    it('keeps the state cookie host-only, with the flow attributes', async () => {
      const event = createMockRequestEvent({ entityType: 'candidate' }, 'en', {
        origin: 'https://t1.zone',
        projectId: TENANT_PROJECT_ID
      });
      await POST(event);

      expect(event.cookies.set).toHaveBeenCalledWith(COOKIE.oidcState, expect.any(String), FLOW_COOKIE_OPTIONS);
    });
  });

  it('answers 500 and sets no cookie when the provider cannot build the URL', async () => {
    mockServerConstants.IDURA_DOMAIN = '';
    const event = createMockRequestEvent({ entityType: 'candidate' });
    await expect(POST(event)).rejects.toMatchObject({ status: 500 });
    expect(event.cookies.set).not.toHaveBeenCalled();
  });
});
