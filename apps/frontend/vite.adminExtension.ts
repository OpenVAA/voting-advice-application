import path from 'node:path';
import { VIRTUAL_MODULES } from './extensionContract.js';
import { instanceDir } from './instanceDir.js';
import {
  renderNavModule,
  renderPagesModule,
  renderServerModule,
  scanAdminExtension
} from './scripts/extension/adminExtension.ts';
import { ICONS } from './src/lib/components/icon/icons.ts';
import type { Plugin } from 'vite';
import type { AdminExtensionScan } from './scripts/extension/adminExtension.ts';

/** The plugin's name. */
export const ADMIN_EXTENSION_PLUGIN_NAME = 'openvaa:admin-extension';

/**
 * Options of {@link adminExtension}.
 */
export interface AdminExtensionOptions {
  /** The absolute repository root, against which the overlay directory resolves. */
  repoRoot: string;
  /** The absolute path of `app.css`, to which the overlay's `admin/` is added as a Tailwind source. */
  appCssPath: string;
  /** The environment the overlay directory variable is read from; the process's by default. */
  env?: Record<string, string | undefined>;
}

/**
 * A Vite plugin that registers a downstream's Admin App extensions, the overlay directory's `admin/`, with the app.
 *
 * When the configuration loads it scans `admin/` with `scanAdminExtension`, so a malformed overlay fails there, naming the path. It then serves three virtual modules (`VIRTUAL_MODULES` of `extensionContract.js`): the navigation entries and project selection, the page components, and the pages' server modules. With no `admin/` all three are empty and nothing else changes.
 *
 * When `admin/` exists it is added to `server.fs.allow`, without which the dev server refuses the browser's requests for the overlay's modules, and named by one `@source` line appended to `app.css`, so Tailwind compiles the classes its components use.
 *
 * It is `enforce: 'pre'` and must be listed before Tailwind, so that Tailwind compiles `app.css` with the `@source` line.
 * @param options - See {@link AdminExtensionOptions}.
 * @returns The Vite plugin.
 */
export function adminExtension({ repoRoot, appCssPath, env = process.env }: AdminExtensionOptions): Plugin {
  const appCss = path.resolve(appCssPath);
  const iconNames = Object.keys(ICONS);
  let scan: AdminExtensionScan | undefined;
  function currentScan(): AdminExtensionScan {
    scan ??= scanAdminExtension({ overlayDir: instanceDir({ repoRoot, env }), iconNames });
    return scan;
  }

  return {
    name: ADMIN_EXTENSION_PLUGIN_NAME,
    enforce: 'pre',

    config() {
      scan = undefined;
      const { dir } = currentScan();
      return dir ? { server: { fs: { allow: [dir] } } } : undefined;
    },

    resolveId(id) {
      if (VIRTUAL_IDS.has(id)) return `\0${id}`;
      return undefined;
    },

    load(id) {
      if (!id.startsWith('\0')) return undefined;
      switch (id.slice(1)) {
        case VIRTUAL_MODULES.nav:
          return renderNavModule(currentScan());
        case VIRTUAL_MODULES.pages:
          return renderPagesModule(currentScan());
        case VIRTUAL_MODULES.server:
          return renderServerModule(currentScan());
        default:
          return undefined;
      }
    },

    transform(code, id) {
      if (path.resolve(cleanId(id)) !== appCss) return undefined;
      const { dir } = currentScan();
      if (!dir) return undefined;
      return { code: `${code}\n${sourceLine(dir)}\n`, map: null };
    }
  };
}

/** The ids of the three virtual modules. */
const VIRTUAL_IDS: ReadonlySet<string> = new Set(Object.values(VIRTUAL_MODULES));

/** The Tailwind `@source` line naming `dir`, with `/` separators. */
function sourceLine(dir: string): string {
  return `@source ${JSON.stringify(dir.split(path.sep).join('/'))};`;
}

/** A module id without its query. */
function cleanId(id: string): string {
  return id.split('?')[0];
}
