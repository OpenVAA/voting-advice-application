import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { configDefaults, defineConfig } from 'vitest/config';
import { VIRTUAL_MODULES } from './extensionContract.js';
import { exactly, extensionAliases } from './vite.extensionAliases';
import { TEXT_CATALOG_MODULE } from './vite.textCatalog';

// `apps/frontend/package.json` declares `type: module`, so `__dirname` does not exist here and this file only ever saw one because Vite's config bundler injects a definition for it. That shim is an implementation detail of the loader, not a property of the module, so derive the directory from `import.meta.url` instead of depending on it.
const here = fileURLToPath(new URL('.', import.meta.url));

// Test files that run in the `node` environment instead of jsdom, which a file pays for whether or not it touches the DOM.
// A glob names a directory (with `**`, the directory and everything under it) and takes only the plain `*.test.ts` files there: `*.svelte.test.ts` files always run in jsdom.
// A directory is listed only when every plain test file in it either declares `@vitest-environment node` or
//   - contains none of the tokens `window`, `document`, `localStorage`, `sessionStorage`, `navigator`, `location`, `HTMLElement`, `mount(`, `render(`, `@testing-library`, `jsdom`, `@vitest-environment-options`,
//   - passes under node, and
//   - imports directly no source that branches on `typeof window` / `typeof document`, `BROWSER` or `$app/env`'s `browser`.
// A new test file outside these directories runs in jsdom; a new plain test file inside one runs in node unless it declares `@vitest-environment jsdom`, so it must meet the conditions above.
// Glob syntax in a route path, `(group)` and `[param]`, is escaped.
// A `@vitest-environment` docblock overrides its project's environment.
const NODE_TEST_GLOBS = [
  'scripts/**/!(*.svelte).test.ts',
  'src/!(*.svelte).test.ts',
  'src/lib/admin/gates/**/!(*.svelte).test.ts',
  'src/lib/admin/pendingTasks/**/!(*.svelte).test.ts',
  'src/lib/analytics/**/!(*.svelte).test.ts',
  'src/lib/api/!(*.svelte).test.ts',
  'src/lib/api/adapters/supabase/adminWriter/**/!(*.svelte).test.ts',
  'src/lib/api/adapters/supabase/feedbackWriter/**/!(*.svelte).test.ts',
  'src/lib/api/adapters/supabase/utils/**/!(*.svelte).test.ts',
  'src/lib/api/utils/**/!(*.svelte).test.ts',
  'src/lib/auth/gates/**/!(*.svelte).test.ts',
  'src/lib/components/!(*.svelte).test.ts',
  'src/lib/components/input/!(*.svelte).test.ts',
  'src/lib/contestant/gates/**/!(*.svelte).test.ts',
  'src/lib/contestant/nominations/**/!(*.svelte).test.ts',
  'src/lib/contestant/tasks/**/!(*.svelte).test.ts',
  'src/lib/contexts/tests/**/!(*.svelte).test.ts',
  'src/lib/contexts/utils/**/!(*.svelte).test.ts',
  'src/lib/contexts/voter/**/!(*.svelte).test.ts',
  'src/lib/cookies/**/!(*.svelte).test.ts',
  'src/lib/dynamic-components/entityList/**/!(*.svelte).test.ts',
  'src/lib/layouts/**/!(*.svelte).test.ts',
  'src/lib/routes/matchers/**/!(*.svelte).test.ts',
  'src/lib/server/analytics/providers/**/!(*.svelte).test.ts',
  'src/lib/server/api/**/!(*.svelte).test.ts',
  'src/lib/server/clientErrors/**/!(*.svelte).test.ts',
  'src/lib/server/http/**/!(*.svelte).test.ts',
  'src/lib/server/i18n/**/!(*.svelte).test.ts',
  'src/lib/server/logging/**/!(*.svelte).test.ts',
  'src/lib/server/shutdown/**/!(*.svelte).test.ts',
  'src/lib/server/startup/**/!(*.svelte).test.ts',
  'src/lib/supabase/**/!(*.svelte).test.ts',
  'src/lib/testing/**/!(*.svelte).test.ts',
  'src/lib/utils/color/**/!(*.svelte).test.ts',
  'src/lib/utils/matching/**/!(*.svelte).test.ts',
  'src/lib/utils/password-validation/**/!(*.svelte).test.ts',
  'src/lib/utils/questions/**/!(*.svelte).test.ts',
  'src/routes/admin/\\[\\[project=uuid\\]\\]/\\(protected\\)/contestants/**/!(*.svelte).test.ts',
  'src/routes/admin/\\[\\[project=uuid\\]\\]/\\(protected\\)/pending-tasks/**/!(*.svelte).test.ts',
  'src/routes/api/admin/**/!(*.svelte).test.ts',
  'src/routes/api/auth/logout/**/!(*.svelte).test.ts',
  'src/routes/api/diagnostics/**/!(*.svelte).test.ts',
  'src/routes/api/health/**/!(*.svelte).test.ts',
  'src/routes/api/oidc/**/!(*.svelte).test.ts',
  'src/routes/contestant/\\(protected\\)/\\[entityType=servedEntityType\\]/\\[entityId=uuid\\]/nominations/!(*.svelte).test.ts',
  'src/routes/contestant/register/!(*.svelte).test.ts',
  'src/routes/contestant/register/identity-provider/**/!(*.svelte).test.ts'
];

export default defineConfig({
  plugins: [svelte({ compilerOptions: { hmr: !process.env.VITEST } })],
  resolve: {
    // Force svelte to resolve via its browser entrypoint so `mount()` / `unmount()` from `svelte` are available in jsdom-backed unit tests.
    // Without this, vitest picks svelte's `index-server.js` (SSR build) and any test that mounts a component fails with `lifecycle_function_unavailable`.
    conditions: ['browser'],
    alias: [
      // Paraglide generated output doesn't exist during tests.
      // These must come before the #lib alias to prevent #lib from matching first.
      {
        find: '#lib/paraglide/runtime.js',
        replacement: path.resolve(here, 'src/lib/testing/__mocks__/paraglide-runtime.ts')
      },
      {
        find: '#lib/paraglide/messages.js',
        replacement: path.resolve(here, 'src/lib/testing/__mocks__/paraglide-messages.ts')
      },
      // The `#lib` subpath import of `package.json`, spelled out so the two stubs above are its only exceptions
      { find: '#lib', replacement: path.resolve(here, 'src/lib') },
      // SvelteKit env modules stub, before `$app/env`, which would otherwise match them as a prefix
      {
        find: '$app/env/public',
        replacement: path.resolve(here, 'src/lib/testing/__mocks__/app-env-public.ts')
      },
      {
        find: '$app/env/private',
        replacement: path.resolve(here, 'src/lib/testing/__mocks__/app-env-private.ts')
      },
      {
        find: '$app/env',
        replacement: path.resolve(here, 'src/lib/testing/__mocks__/app-env.ts')
      },
      {
        find: '$app/paths',
        replacement: path.resolve(here, 'src/lib/testing/__mocks__/app-paths.ts')
      },
      {
        find: '$app/forms',
        replacement: path.resolve(here, 'src/lib/testing/__mocks__/app-forms.ts')
      },
      {
        find: '$app/server',
        replacement: path.resolve(here, 'src/lib/testing/__mocks__/app-server.ts')
      },
      {
        find: '$app/state',
        replacement: path.resolve(here, 'src/lib/testing/__mocks__/app-state.ts')
      },
      {
        find: '$app/navigation',
        replacement: path.resolve(here, 'src/lib/testing/__mocks__/app-navigation.ts')
      },
      // The two public import modules of the downstream contract, as `vite.config.ts` resolves them
      ...extensionAliases(here),
      // The admin-extension plugin's virtual modules, each an empty registry; each id matched exactly, as one is a prefix of the others
      ...(
        [
          [VIRTUAL_MODULES.endpoints, 'api-extension.ts'],
          [VIRTUAL_MODULES.nav, 'admin-extension-nav.ts'],
          [VIRTUAL_MODULES.pages, 'admin-extension.ts'],
          [VIRTUAL_MODULES.server, 'admin-extension-server.ts']
        ] as const
      ).map(([id, stub]) => ({
        find: exactly(id),
        replacement: path.resolve(here, 'src/lib/testing/__mocks__', stub)
      })),
      // The catalogue of every text, a few of them
      {
        find: exactly(TEXT_CATALOG_MODULE),
        replacement: path.resolve(here, 'src/lib/testing/__mocks__/text-catalog.ts')
      }
    ]
  },
  test: {
    globals: true,
    projects: [
      {
        extends: true,
        test: { name: 'jsdom', environment: 'jsdom', exclude: [...configDefaults.exclude, ...NODE_TEST_GLOBS] }
      },
      { extends: true, test: { name: 'node', environment: 'node', include: NODE_TEST_GLOBS } }
    ]
  }
});
