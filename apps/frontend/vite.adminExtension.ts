import path from 'node:path';
import { VIRTUAL_MODULES } from './extensionContract.js';
import { instanceDir } from './instanceDir.js';
import {
  isInside,
  isServerOnlyOverlayPath,
  renderNavModule,
  renderPagesModule,
  renderServerModule,
  scanAdminExtension
} from './scripts/extension/adminExtension.ts';
import { renderEndpointsModule, scanApiExtension } from './scripts/extension/apiExtension.ts';
import { extensionMessageKeys } from './scripts/i18n/instanceMessages.ts';
import { ICONS } from './src/lib/components/icon/icons.ts';
import type { Plugin, Rollup } from 'vite';
import type { AdminExtensionScan } from './scripts/extension/adminExtension.ts';
import type { ApiExtensionScan } from './scripts/extension/apiExtension.ts';

/** The plugin's name. */
export const ADMIN_EXTENSION_PLUGIN_NAME = 'openvaa:admin-extension';

/**
 * Options of {@link adminExtension}.
 */
export interface AdminExtensionOptions {
  /** The absolute repository root, against which the overlay directory resolves. */
  repoRoot: string;
  /** The absolute path of `apps/frontend`, whose `project.inlang` the overlay's messages are read against. */
  frontendDir: string;
  /** The deployment's default locale, whose overlay messages every navigation label must be in; the frontend project's base locale when omitted. */
  defaultLocale?: string;
  /** The absolute path of `app.css`, to which the overlay's `admin/` is added as a Tailwind source. */
  appCssPath: string;
  /** The environment the overlay directory variable is read from; the process's by default. */
  env?: Record<string, string | undefined>;
}

/**
 * A Vite plugin that registers a downstream's Admin App extensions and API endpoints, the overlay directory's `admin/` and `api/`, with the app.
 *
 * When the configuration loads it scans `api/` with `scanApiExtension` and `admin/` with `scanAdminExtension`, checking each navigation label against the overlay's downstream message keys (`extensionMessageKeys`), so a malformed overlay fails there, naming the path. It then serves four virtual modules (`VIRTUAL_MODULES` of `extensionContract.js`): the navigation entries and project selection, the page components, the pages' server modules, and the endpoints. Without the two directories all four are empty and nothing else changes.
 *
 * When `admin/` exists it is added to `server.fs.allow`, without which the dev server refuses the browser's requests for the overlay's modules, and named by one `@source` line appended to `app.css`, so Tailwind compiles the classes its components use.
 *
 * In a client environment it refuses the two server virtual modules, every module under `api/` and every module under `admin/` that `isServerOnlyOverlayPath` marks server-only (a `*.server.*` file, or a file under a `server/` directory), naming the module and its importer: at resolution for a relative or absolute import, and at load for any other route. SvelteKit's own server-only check never applies to a module outside the Vite root, so this refusal is what keeps a downstream's server code out of the browser.
 *
 * It is `enforce: 'pre'` and must be listed before Tailwind, so that Tailwind compiles `app.css` with the `@source` line.
 * @param options - See {@link AdminExtensionOptions}.
 * @returns The Vite plugin.
 */
export function adminExtension({
  repoRoot,
  frontendDir,
  defaultLocale,
  appCssPath,
  env = process.env
}: AdminExtensionOptions): Plugin {
  const appCss = path.resolve(appCssPath);
  const iconNames = Object.keys(ICONS);
  let scan: AdminExtensionScan | undefined;
  function currentScan(): AdminExtensionScan {
    scan ??= scanAdminExtension({
      overlayDir: instanceDir({ repoRoot, env }),
      iconNames,
      messageKeys: extensionMessageKeys({ frontendDir, repoRoot, env, defaultLocale })
    });
    return scan;
  }
  let apiScan: ApiExtensionScan | undefined;
  function currentApiScan(): ApiExtensionScan {
    apiScan ??= scanApiExtension({ overlayDir: instanceDir({ repoRoot, env }) });
    return apiScan;
  }
  /** Whether a file is an overlay module that must never reach the client. */
  function isServerOnly(file: string): boolean {
    const { dir } = currentScan();
    const { dir: apiDir } = currentApiScan();
    return (!!apiDir && isInside(file, apiDir)) || (!!dir && isServerOnlyOverlayPath(file, dir));
  }
  /** Whether a file lies in one of the overlay's two module directories. */
  function isOverlayModule(file: string): boolean {
    return [currentScan().dir, currentApiScan().dir].some((dir) => dir !== null && isInside(file, dir));
  }

  return {
    name: ADMIN_EXTENSION_PLUGIN_NAME,
    enforce: 'pre',

    config() {
      scan = undefined;
      apiScan = undefined;
      currentApiScan();
      const { dir } = currentScan();
      return dir ? { server: { fs: { allow: [dir] } } } : undefined;
    },

    async resolveId(id, importer, options) {
      const client = isClient(this);
      if (VIRTUAL_IDS.has(id)) {
        if (client && SERVER_VIRTUAL_IDS.has(id)) this.error(refusal(id, importer));
        return `\0${id}`;
      }
      if (!client || !importer) return undefined;
      const from = cleanId(importer);
      const target = isPathLike(id) ? path.resolve(path.dirname(from), id) : null;
      if (!isOverlayModule(from) && !(target && isOverlayModule(target))) return undefined;
      const resolved = await this.resolve(id, importer, { ...options, skipSelf: true });
      const file = resolved ? cleanId(resolved.id) : target;
      if (file && isServerOnly(file)) this.error(refusal(file, from));
      return resolved;
    },

    load(id) {
      const client = isClient(this);
      if (client && isServerOnly(cleanId(id))) this.error(refusal(cleanId(id), importerOf(this, id)));
      if (!id.startsWith('\0')) return undefined;
      if (client && SERVER_VIRTUAL_IDS.has(id.slice(1))) this.error(refusal(id.slice(1), importerOf(this, id)));
      switch (id.slice(1)) {
        case VIRTUAL_MODULES.nav:
          return renderNavModule(currentScan());
        case VIRTUAL_MODULES.pages:
          return renderPagesModule(currentScan());
        case VIRTUAL_MODULES.server:
          return renderServerModule(currentScan());
        case VIRTUAL_MODULES.endpoints:
          return renderEndpointsModule(currentApiScan());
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

/** The ids of the four virtual modules. */
const VIRTUAL_IDS: ReadonlySet<string> = new Set(Object.values(VIRTUAL_MODULES));

/** The ids of the virtual modules refused in the client. */
const SERVER_VIRTUAL_IDS: ReadonlySet<string> = new Set([VIRTUAL_MODULES.server, VIRTUAL_MODULES.endpoints]);

/** The Tailwind `@source` line naming `dir`, with `/` separators. */
function sourceLine(dir: string): string {
  return `@source ${JSON.stringify(dir.split(path.sep).join('/'))};`;
}

/** A module id without its query. */
function cleanId(id: string): string {
  return id.split('?')[0];
}

/** The part of a plugin context the client refusal reads. */
interface RefusalContext {
  environment: { config: { consumer: string } };
  getModuleInfo: (id: string) => Pick<Rollup.ModuleInfo, 'importers'> | null;
}

/** Whether a hook runs for the client. */
function isClient(context: RefusalContext): boolean {
  return context.environment.config.consumer === 'client';
}

/** The first known importer of a module, for the refusal's message. */
function importerOf(context: RefusalContext, id: string): string | undefined {
  return context.getModuleInfo(id)?.importers[0];
}

/** The refusal of a server-only module in the client, naming the module and its importer. */
function refusal(id: string, importer: string | undefined): string {
  return `${ADMIN_EXTENSION_PLUGIN_NAME}: ${id} is server-only and cannot be part of the client bundle; it is imported by ${importer ?? 'an unknown module'}. In the overlay, a *.server.* module, a module under a server/ directory or under api/, ${VIRTUAL_MODULES.server} and ${VIRTUAL_MODULES.endpoints} may be imported only by page.server.ts and other server-only modules.`;
}

/** Whether an import id is a relative or absolute path rather than a package or alias. */
function isPathLike(id: string): boolean {
  return id.startsWith('./') || id.startsWith('../') || path.isAbsolute(id);
}
