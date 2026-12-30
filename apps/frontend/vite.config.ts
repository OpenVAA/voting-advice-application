import { fileURLToPath } from 'node:url';
import { paraglideVitePlugin } from '@inlang/paraglide-js';
import { defaultLocaleCode, staticSettings } from '@openvaa/app-shared';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';
import { keepAssetsDirFresh } from './instanceAssets.js';
import kitConfig from './kit.config.js';
import { PARAGLIDE_OPTIONS } from './paraglide.options.ts';
import { assertCompiledMessages } from './scripts/i18n/assertCompiledMessages.ts';
import { adminExtension } from './vite.adminExtension.ts';
import { extensionAliases } from './vite.extensionAliases.ts';
import { ignoreUnchangedGenerated } from './vite.ignoreUnchangedGenerated.ts';
import { resolveProjectIdEnv } from './vite.projectIdEnv.ts';
import { restartOnRootEnv } from './vite.restartOnRootEnv.ts';
import { settingsTheme } from './vite.settingsTheme.ts';
import { textCatalog } from './vite.textCatalog.ts';

// The root `.env` lives two levels above `apps/frontend`. `apps/frontend/package.json` declares `type: module`, so `__dirname` is unavailable here — derive the repo root from `import.meta.url`.
const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const appCssPath = fileURLToPath(new URL('./src/app.css', import.meta.url));
const compiledMessagesDir = fileURLToPath(new URL(`${PARAGLIDE_OPTIONS.outdir}/`, import.meta.url));

export default defineConfig(({ mode }) => {
  // The prefix is the literal variable name: `FRONTEND_PORT` carries no `VITE_` prefix, so Vite's default prefix would match nothing, and the empty-string prefix would pull in every entry of a secrets file. `loadEnv` overlays `process.env` AFTER the parsed file, so a one-off shell prefix (`FRONTEND_PORT=5273 yarn dev`) still overrides a persistent value in the root `.env`.
  const env = loadEnv(mode, repoRoot, 'FRONTEND_PORT');

  // SvelteKit reads this same root `.env` (`env.dir` in `kit.config.js`), but any `process.env` entry overrides the file, an empty one included, so the two project ids are copied in from the file wherever the shell left them unset or blank. Only those two keys cross over; see `vite.projectIdEnv.ts`.
  resolveProjectIdEnv({ mode, repoRoot, target: process.env });

  return {
    plugins: [
      // First, so that its `transform` sees each generated file as it was read from disk.
      ignoreUnchangedGenerated(
        fileURLToPath(new URL(`./${kitConfig.outDir ?? '.svelte-kit'}/generated/`, import.meta.url))
      ),
      // Must precede Tailwind so the DaisyUI themes compile from the settings' colours and font.
      settingsTheme({ appCssPath, settings: staticSettings }),
      // A downstream's Admin App pages, navigation and project selection from the overlay's `admin/`; before Tailwind, which must see the `@source` line it adds to `app.css`.
      adminExtension({
        repoRoot,
        frontendDir: fileURLToPath(new URL('./', import.meta.url)),
        defaultLocale: defaultLocaleCode(staticSettings.supportedLocales),
        appCssPath
      }),
      tailwindcss(),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      paraglideVitePlugin(PARAGLIDE_OPTIONS) as any,
      textCatalog({ frontendDir: fileURLToPath(new URL('./', import.meta.url)), project: PARAGLIDE_OPTIONS.project }),
      {
        name: 'openvaa:assert-compiled-messages',
        apply: 'build',
        // `buildStart` is a parallel hook and Paraglide compiles in its own; `sequential` waits for the earlier plugins' hooks, so the check reads the finished output and a build with no message fails before it can be cached.
        buildStart: {
          order: 'post',
          sequential: true,
          handler() {
            assertCompiledMessages({ outdir: PARAGLIDE_OPTIONS.outdir, project: PARAGLIDE_OPTIONS.project });
          }
        }
      },
      sveltekit(kitConfig),
      {
        // Every page imports the compiled messages of every locale, megabytes of generated code, and the dev server builds a source map of a module that has none on each request for it. An empty map tells it to send the module as it is.
        name: 'openvaa:no-source-map-for-compiled-messages',
        apply: 'serve',
        enforce: 'post',
        transform(code, id) {
          if (id.startsWith(compiledMessagesDir)) return { code, map: { mappings: '' } };
        }
      },
      restartOnRootEnv(repoRoot),
      {
        name: 'openvaa:keep-instance-assets-fresh',
        apply: 'serve',
        configureServer(server) {
          const stop = keepAssetsDirFresh(kitConfig.files?.assets);
          server.httpServer?.once('close', stop);
        }
      }
    ],
    resolve: {
      // `$extension` and `$extension-server`, the downstream contract's two public import modules, which a downstream's overlay files import from outside the frontend workspace
      alias: extensionAliases(fileURLToPath(new URL('./', import.meta.url))),
      preserveSymlinks: true
    },
    server: {
      // A checkout with a stack slot (`scripts/stack-slot.sh`) moves the default port by 10 per slot, so two worktrees' dev servers do not collide.
      port: Number(env.FRONTEND_PORT) || 5173 + 10 * Number(process.env.OPENVAA_STACK_SLOT || 0),
      // Refuse a same-address bind so `yarn dev` cannot silently serve on a different port than Playwright targets. This does NOT refuse a wildcard shadow-bind: a process holding the IPv6 wildcard lets Vite additionally bind the more specific loopback address with no bind error at all — that case is caught by the E2E preflight in `tests/global-setup.ts`. Both halves are measured in the planning record (see phase 137).
      strictPort: true
    }
  };
});
