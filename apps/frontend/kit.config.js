import { fileURLToPath } from 'node:url';
import adapter from '@sveltejs/adapter-node';
import { instanceAssetsDir } from './instanceAssets.js';

// The repo-root `.env` lives two levels above `apps/frontend`. `apps/frontend/package.json` declares `type: module`, so `__dirname` is unavailable here — derive the repo root from `import.meta.url`, the same idiom `vite.config.ts` already uses.
const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const frontendDir = fileURLToPath(new URL('./', import.meta.url));
const assetsDir = instanceAssetsDir({ repoRoot, frontendDir });

/**
 * The options of the `sveltekit()` Vite plugin, kept in their own module so that `kit.config.test.ts` can import them without starting Vite.
 * @type {import('@sveltejs/kit/vite').Config}
 */
const config = {
  compilerOptions: {
    runes: true
  },
  dynamicCompileOptions({ filename }) {
    if (!filename.includes('node_modules')) {
      return { runes: true };
    }
  },
  adapter: adapter({}),
  // Point SvelteKit's env loader at the repo-root `.env`, the canonical env file (its template is the root `.env.example`).
  //
  // Without this, `env.dir` defaults to `process.cwd()`. `yarn workspace @openvaa/frontend dev` runs vite with cwd `apps/frontend`, so SvelteKit would read `apps/frontend/.env`, and every variable set only at the root would be `undefined` in `$app/env/public` and `$app/env/private`. The `??` defaults in `#lib/utils/constants.ts` then turn those into plausible-looking values: `PUBLIC_IDENTITY_PROVIDER_TYPE` becomes `'idura-ftn'` whatever the root file says, and every other identity-provider variable is empty, so clicking "Identify yourself" fails.
  //
  // `vite.projectIdEnv.ts` covers the two project ids (`PUBLIC_PROJECT_ID`/`E2E_PROJECT_ID`) for a different reason: SvelteKit's `loadEnv` lets any `process.env` entry override the file, an empty one included, so that bridge runs first, in the Vite config, and writes the file's ids wherever the shell left them empty. Do not add more per-variable bridges like it; this setting makes them unnecessary.
  //
  // Safe by SvelteKit's own design: the public env module exposes only `PUBLIC_`-prefixed keys, so pointing the loader at a file full of secrets does not widen what reaches the browser.
  env: {
    dir: repoRoot
  },
  // An instance's `instance/static/` files replace the frontend's own by path. SvelteKit serves, lists and copies a single assets directory, so the replacement goes through a merged copy that `instanceAssetsDir` builds.
  //
  // With no instance assets the key is not set, and the default `static` directory is used unchanged.
  ...(assetsDir === 'static' ? {} : { files: { assets: assetsDir } }),
  // The Content-Security-Policy of every page. Scripts run only from this origin or with the page's nonce, which SvelteKit puts on its own inline scripts. Styles keep `'unsafe-inline'` because components and a project's theme set `style` attributes. Images, media, fonts and font stylesheets load from any `https:` address, since a project names its own. `connect-src` names this origin only; `securityHeadersHandle` adds the Supabase origin, which is known at run time, and forbids framing the signed-in apps.
  csp: {
    mode: 'auto',
    directives: {
      'default-src': ['self'],
      // The hash is the confirm page's inline guard (`earlySubmitGuard.ts`), which must run before any module loads and so cannot carry the nonce's script.
      'script-src': ['self', 'sha256-EDruDkFXsk9jlEYzNSBQlwuRxk5CwUgnJrAT91WDDcE='],
      // The one inline handler allowed is the text Svelte renders on an element with a `load` or `error` listener, `this.__e=event`, which keeps an event that fires before hydration.
      'script-src-attr': ['unsafe-hashes', 'sha256-7dQwUgLau1NFCCGjfn9FsYptB6ZtWxJin6VohGIu20I='],
      'style-src': ['self', 'unsafe-inline', 'https:'],
      'img-src': ['self', 'data:', 'blob:', 'https:'],
      'media-src': ['self', 'blob:', 'https:'],
      'font-src': ['self', 'data:', 'https:'],
      'connect-src': ['self'],
      'frame-src': ['self'],
      'worker-src': ['self', 'blob:'],
      'object-src': ['none'],
      'base-uri': ['none']
    }
  },
  version: {
    // The build id. `BUILD_SHA` names the commit the build is made from, and the name reaches the client as `/_app/version.json` and as the `version` export of `$app/env`.
    //
    // The `|| undefined` is load-bearing. An unset Docker build argument arrives as an empty string, and kit accepts an empty string as a name, where `undefined` makes it fall back to a time-based one. Every build would then share one version, and the client's version poll would never see a new deployment.
    name: process.env.BUILD_SHA || undefined,
    pollInterval: 5 * 60 * 1000
  }
};

export default config;
