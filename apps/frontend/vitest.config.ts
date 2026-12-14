import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

// `apps/frontend/package.json` declares `type: module`, so `__dirname` does not exist here and this file only ever saw one because Vite's config bundler injects a definition for it. That shim is an implementation detail of the loader, not a property of the module, so derive the directory from `import.meta.url` instead of depending on it.
const here = fileURLToPath(new URL('.', import.meta.url));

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
        replacement: path.resolve(here, 'src/lib/testing/__mocks__/app-environment.ts')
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
        find: '$app/state',
        replacement: path.resolve(here, 'src/lib/testing/__mocks__/app-state.ts')
      },
      {
        find: '$app/navigation',
        replacement: path.resolve(here, 'src/lib/testing/__mocks__/app-navigation.ts')
      }
    ]
  },
  test: {
    globals: true,
    environment: 'jsdom'
  }
});
