/**
 * The virtual modules the admin-extension Vite plugin (`vite.adminExtension.ts`) serves from the overlay directory's `admin/` and `api/`. Without them every registry is empty.
 */

/** The Admin navigation's entries and project selection. It imports no page component, so the navigation does not pull the pages into every Admin page's bundle. */
declare module 'virtual:openvaa/admin-extension-nav' {
  import type { Component } from 'svelte';
  import type { AdminNavEntry, ProjectSelectionProps } from '#lib/extension/types.ts';

  /** The validated entries of `admin/nav.json`, in their order. */
  export const nav: ReadonlyArray<AdminNavEntry>;
  /** The component of `admin/ProjectSelection.svelte`, or `null` when there is none. */
  export const ProjectSelection: Component<ProjectSelectionProps> | null;
}

/** The page components, imported by the dispatcher page alone. */
declare module 'virtual:openvaa/admin-extension' {
  import type { Component } from 'svelte';
  import type { AdminExtensionPageProps } from '#lib/extension/types.ts';

  /** Each page name mapped to its `Page.svelte`, in a frozen registry with no prototype: look a name up with `Object.hasOwn`. */
  export const pages: Readonly<Record<string, Component<AdminExtensionPageProps>>>;
}

/** The pages' server modules; refused in the client. */
declare module 'virtual:openvaa/admin-extension-server' {
  import type { Action, ServerLoadEvent } from '@sveltejs/kit';

  /** Each page name mapped to its `page.server.ts`'s `load` and `actions` (an empty object for a page without one), in a frozen registry with no prototype: look a name up with `Object.hasOwn`. */
  export const pages: Readonly<
    Record<string, { load?: (event: ServerLoadEvent) => unknown; actions?: Record<string, Action> }>
  >;
  /** Every page's action names, sorted. */
  export const actionNames: ReadonlyArray<string>;
  /** Whether `admin/ProjectSelection.svelte` is registered. */
  export const hasProjectSelection: boolean;
}

/** The API endpoints of the overlay's `api/`; refused in the client. */
declare module 'virtual:openvaa/api-extension' {
  import type { RequestHandler } from '@sveltejs/kit';

  /** Each endpoint name mapped to its functions by HTTP method, both in frozen registries with no prototype: look a name up with `Object.hasOwn`. */
  export const endpoints: Readonly<Record<string, Readonly<Record<string, RequestHandler>>>>;
}
