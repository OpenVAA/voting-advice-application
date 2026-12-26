import fs from 'node:fs';
import path from 'node:path';
import { isRegularFile, refuseSymbolicLink, registry, requireSegmentName, walkModules } from './adminExtension.ts';
import {
  API_ENDPOINT_MODULE,
  API_EXTENSION_DIR,
  API_FILE_EXTENSIONS,
  API_METHODS,
  API_SHARED_DIR
} from '../../extensionContract.js';
import { lstatOrNull } from '../../overlayFiles.js';

/**
 * Scans and validates a downstream's API endpoints, the overlay directory's `api/`, and renders the source of the virtual module that registers them.
 *
 * `api/` holds one directory per endpoint, `<endpoint>/server.ts` with any further `.ts` or `.json` module of its own at any depth, and `lib/`, the modules the endpoints share. Nothing else, and no symbolic link. Every refusal throws an error naming the path and the rule.
 */

/**
 * One endpoint directory under `api/`.
 */
export interface ApiEndpointScan {
  /** The endpoint's name, its directory's name and its URL segment. */
  name: string;
  /** The absolute path of its `server.ts`. */
  module: string;
}

/**
 * What {@link scanApiExtension} found.
 */
export interface ApiExtensionScan {
  /** The absolute path of the overlay's `api/`, or `null` when it has none. */
  dir: string | null;
  /** The endpoints, sorted by name. */
  endpoints: Array<ApiEndpointScan>;
}

/**
 * Scans and validates the overlay's `api/`.
 * @param options.overlayDir - The absolute overlay directory, as `instanceDir` resolves it.
 * @returns The endpoints; an empty scan with `dir: null` when the overlay has no `api/`.
 * @throws When anything under `api/` breaks a rule of the layout; the error names the path and the rule.
 */
export function scanApiExtension({ overlayDir }: { overlayDir: string }): ApiExtensionScan {
  const dir = path.join(overlayDir, API_EXTENSION_DIR);
  const stats = lstatOrNull(dir);
  if (!stats) return { dir: null, endpoints: [] };
  refuseSymbolicLink(dir, stats);
  if (!stats.isDirectory()) throw new Error(`${dir} must be a directory.`);

  const endpoints: Array<ApiEndpointScan> = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const entry = path.join(dir, name);
    const entryStats = fs.lstatSync(entry);
    refuseSymbolicLink(entry, entryStats);
    if (!entryStats.isDirectory())
      throw new Error(
        `${entry} is not allowed: ${API_EXTENSION_DIR}/ may hold only ${API_SHARED_DIR}/ and endpoint directories holding ${API_ENDPOINT_MODULE}.`
      );
    if (name !== API_SHARED_DIR) requireSegmentName(entry, 'endpoint');
    walkModules(entry, API_FILE_EXTENSIONS);
    if (name === API_SHARED_DIR) continue;
    const module = path.join(entry, API_ENDPOINT_MODULE);
    if (!isRegularFile(module))
      throw new Error(`${entry} has no ${API_ENDPOINT_MODULE} file; every endpoint needs one.`);
    endpoints.push({ name, module });
  }
  return { dir, endpoints };
}

/**
 * Renders the endpoints module: `endpoints`, each endpoint name mapped to its functions by HTTP method, in frozen registries with no prototype.
 *
 * Evaluating the module throws, naming the endpoint, when its `server.ts` exports anything but a function under a method's name, or exports nothing.
 * @param scan - The scan.
 * @returns The module's source.
 */
export function renderEndpointsModule({ endpoints }: ApiExtensionScan): string {
  return [
    ...endpoints.map(({ module }, i) => `import * as Endpoint${i} from ${JSON.stringify(module)};`),
    `const METHODS = ${JSON.stringify(API_METHODS)};`,
    'function checkEndpoint(name, module) {',
    '  const entries = Object.entries(module);',
    '  const wrong = entries.find(([key, value]) => !METHODS.includes(key) || typeof value !== "function");',
    '  if (wrong || entries.length === 0)',
    `    throw new Error(\`The endpoint '\${name}': ${API_ENDPOINT_MODULE} must export functions named \${METHODS.join(', ')} and nothing else\${wrong ? \`; it exports '\${wrong[0]}'\` : ''}.\`);`,
    '  return Object.freeze(Object.assign(Object.create(null), Object.fromEntries(entries)));',
    '}',
    `export const endpoints = ${registry(endpoints.map(({ name }, i) => `${JSON.stringify(name)}: checkEndpoint(${JSON.stringify(name)}, Endpoint${i})`))};`,
    ''
  ].join('\n');
}
