/**
 * Runnable entrypoint for the mock OIDC issuer of the identity-provider E2E specs. Localhost-only, TEST-ONLY.
 *
 * Started by `tests/scripts/e2e-run.sh` (`tsx tests/tests/support/mockOidcIssuerEntry.ts`) in every run, which waits for its JWKS endpoint to answer and stops it at teardown. It starts the issuer on a FIXED port bound to 127.0.0.1 only, logs a ready line, and stays alive until terminated.
 *
 * The issuer serves authorize/token/JWKS over HTTPS with the committed self-signed localhost cert (see `mockOidcIssuer.ts` for the full security/HTTPS rationale).
 *
 * Redirect URIs: unset by default, so the issuer accepts any. `MOCK_OIDC_REDIRECT_URIS`, a comma list the host-mode run sets, registers those URIs alone (see `parseRedirectUris` and the issuer's `redirectUris` option).
 *
 * Port: defaults to 9443; override with MOCK_OIDC_PORT. The SvelteKit server's `IDURA_DOMAIN` / `IDENTITY_PROVIDER_JWKS_URI` must point at this host:port; `tests/scripts/e2e-run.sh` gives the dev server that environment.
 */
import { createMockOidcIssuer, parseRedirectUris } from './mockOidcIssuer';

const PORT = process.env.MOCK_OIDC_PORT ? Number(process.env.MOCK_OIDC_PORT) : 9443;

async function main(): Promise<void> {
  const issuer = createMockOidcIssuer({
    port: PORT,
    redirectUris: parseRedirectUris(process.env.MOCK_OIDC_REDIRECT_URIS)
  });

  function shutdown(): void {
    void issuer.stop().finally(() => process.exit(0));
  }
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  await issuer.start();
  // Ready line — the wrapper's readiness probe waits on the URL; this log, in the run directory's mock-issuer.log, confirms that the issuer bound successfully.

  console.log(`mock OIDC issuer ready at ${issuer.url} (127.0.0.1 only, TEST-ONLY)`);
}

void main().catch((err) => {
  console.error('mock OIDC issuer failed to start:', err);
  process.exit(1);
});
