/**
 * Every reserved name of the downstream contract, defined once.
 *
 * A downstream repository extends the frontend by adding files under the overlay directory only; these constants name the places it may add to and the names upstream keeps for it, and every reader of those names imports them from here. Plain JavaScript, so Vite's configuration, Node scripts and TypeScript can all import it.
 */

/** The environment variable that names another overlay directory than the repository's `instance/`. */
export const OVERLAY_DIR_VARIABLE = 'OPENVAA_INSTANCE_DIR';

/** The overlay's directory of Admin App extensions. */
export const ADMIN_EXTENSION_DIR = 'admin';

/** The directory under `admin/` holding one directory per Admin page. */
export const ADMIN_PAGES_DIR = 'pages';

/** The directory under `admin/` holding components and helpers the pages share, at any depth. */
export const ADMIN_SHARED_DIR = 'lib';

/** A page directory's component, required: its default export renders the page. */
export const ADMIN_PAGE_COMPONENT = 'Page.svelte';

/** A page directory's optional server module, exporting `load` and/or named `actions`. */
export const ADMIN_PAGE_SERVER = 'page.server.ts';

/** The file under `admin/` listing the Admin navigation entries. */
export const ADMIN_NAV_FILE = 'nav.json';

/** The optional component under `admin/` that renders the Admin App's project selection. */
export const ADMIN_PROJECT_SELECTION = 'ProjectSelection.svelte';

/** The file extensions accepted under a page directory and under `admin/lib/`. */
export const ADMIN_FILE_EXTENSIONS = Object.freeze(['.svelte', '.ts', '.json']);

/**
 * Regular-expression sources matching an overlay module that must never reach the client: a `*.server.*` file, or any file under a `server/` directory. Each is tested against the module's path relative to `admin/`, with `/` separators and a leading `/`.
 */
export const ADMIN_SERVER_ONLY_PATTERNS = Object.freeze(['[/.]server\\.[^/]+$', '/server/']);

/** The pattern the name of a page's or an endpoint's directory, and so its URL segment, must match. */
export const EXTENSION_NAME_PATTERN = '^[a-z][a-z0-9-]{0,39}$';

/** Names refused for a page, an endpoint and any directory below one or below a `lib/`: the Docker build context drops every directory of these names, so its modules would build locally and be missing from the image. */
export const EXTENSION_RESERVED_NAMES = Object.freeze(['build', 'node_modules']);

/** The URL segment reserved for a downstream: its Admin pages, `/admin/[<project>/]ext/<page>`, and its endpoints, `/api/ext/<endpoint>`. */
export const EXTENSION_ROUTE_SEGMENT = 'ext';

/** The overlay's directory of API endpoints, one directory per endpoint. Every module under it is server-only. */
export const API_EXTENSION_DIR = 'api';

/** The directory under `api/` holding modules the endpoints share, at any depth, and so no endpoint's name. */
export const API_SHARED_DIR = 'lib';

/** An endpoint directory's module, required: it exports one function per HTTP method it answers. */
export const API_ENDPOINT_MODULE = 'server.ts';

/** The file extensions accepted under `api/`. */
export const API_FILE_EXTENSIONS = Object.freeze(['.ts', '.json']);

/** The HTTP methods an endpoint module may export a function for. */
export const API_METHODS = Object.freeze(['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS']);

/** The fields of a navigation entry in `nav.json`, in order. */
export const NAV_ENTRY_FIELDS = Object.freeze(['page', 'label', 'icon']);

/** The most navigation entries `nav.json` may list. */
export const NAV_ENTRY_LIMIT = 12;

/** The prefix of a message key that opens a downstream message namespace rather than overriding an upstream message. */
export const MESSAGE_NAMESPACE_PREFIX = 'ext.';

/** The member of the stored app settings a downstream owns; upstream never reads it. */
export const EXTENSION_SETTINGS_MEMBER = 'ext';

/** The directory under the overlay's `static/`, and the URL path segment, for a downstream's new static assets. */
export const EXTENSION_STATIC_DIR = 'ext';

/** The two import aliases that are the only upstream code a downstream imports: client-safe and server-only. */
export const PUBLIC_MODULES = Object.freeze({ client: '$extension', server: '$extension-server' });

/** The files the two import aliases resolve to, relative to the frontend workspace. */
export const PUBLIC_MODULE_FILES = Object.freeze({
  client: 'src/lib/extension/index.ts',
  server: 'src/lib/server/extension/index.ts'
});

/** The framework modules a downstream file may import besides the two public modules; a downstream cannot add a package. */
export const ALLOWED_FRAMEWORK_IMPORTS = Object.freeze(['svelte', 'svelte/*', '$app/*', '@sveltejs/kit']);

/** The packages a downstream's endpoint may import besides those: what a server of tools for connected programs is written with. */
export const ALLOWED_ENDPOINT_IMPORTS = Object.freeze(['@modelcontextprotocol/server', 'zod']);

/** The virtual modules the admin-extension Vite plugin serves: the navigation (entries and project selection), the page components, the pages' server modules, and the endpoints. */
export const VIRTUAL_MODULES = Object.freeze({
  nav: 'virtual:openvaa/admin-extension-nav',
  pages: 'virtual:openvaa/admin-extension',
  server: 'virtual:openvaa/admin-extension-server',
  endpoints: 'virtual:openvaa/api-extension'
});
