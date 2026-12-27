import type { UserProject } from '@openvaa/app-shared';
import type { IconName } from '#lib/components/icon/index.ts';

/**
 * A message key in a downstream's own namespace: a key of the overlay's `messages/<locale>.json` that begins `ext.`.
 */
export type ExtensionMessageKey = `ext.${string}`;

/**
 * The props the Admin App passes to a downstream page's `Page.svelte`.
 */
export interface AdminExtensionPageProps<TData = Record<string, unknown>, TForm = unknown> {
  /** What the page's `load` in `page.server.ts` returned, or an empty object when it has none. */
  data: TData;
  /** What the page's last named action returned, or `null`. */
  form: TForm | null;
  /** The path segments after the page's own, `[]` for the page itself. */
  rest: ReadonlyArray<string>;
}

/**
 * One project the Admin App's project selection offers.
 */
export interface ProjectChoice {
  /** The project's id. */
  id: string;
  /** The project's name. */
  name: string;
  /** The project's status; an archived project is offered too, marked by it. */
  status: UserProject['status'];
  /** Whether this is the project the current page belongs to. */
  current: boolean;
}

/**
 * The props the Admin App passes to a downstream's `ProjectSelection.svelte`.
 */
export interface ProjectSelectionProps {
  /** The caller's admin projects this deployment serves, ordered by name then id. */
  projects: ReadonlyArray<ProjectChoice>;
  /** The id of the project the current page belongs to. */
  currentProjectId: string;
  /** The Admin home of a project; every link the component draws with it must carry `data-sveltekit-reload`. */
  hrefFor: (projectId: string) => string;
}

/**
 * One navigation entry of the overlay's `admin/nav.json`.
 */
export interface AdminNavEntry {
  /** The name of the page the entry opens, a directory under `admin/pages/`. */
  page: string;
  /** The key of the entry's label in the downstream's message namespace. */
  label: ExtensionMessageKey;
  /** The entry's icon. */
  icon: IconName;
  /** Draw the entry only for a caller to whom the project selection offers more than one project, so never without a `ProjectSelection.svelte`. */
  severalProjects?: true;
}
