import { readTextCatalog, textCatalogFiles } from './scripts/i18n/textCatalog.ts';
import type { Plugin } from 'vite';

/** The module that holds every text a project can reword, in every locale. */
export const TEXT_CATALOG_MODULE = 'virtual:openvaa/text-catalog';

/** The plugin's name. */
export const TEXT_CATALOG_PLUGIN_NAME = 'openvaa:text-catalog';

/** Options of {@link textCatalog}. */
export interface TextCatalogOptions {
  /** The absolute path of `apps/frontend`. */
  frontendDir: string;
  /** The inlang project that Paraglide compiles, relative to `frontendDir`. */
  project: string;
}

/**
 * A Vite plugin that serves {@link TEXT_CATALOG_MODULE} from the message catalogues the application is compiled from. The module holds every text in every locale, over a megabyte, so it is the server's alone: a client module that imports it fails the build.
 * @param options - See {@link TextCatalogOptions}.
 */
export function textCatalog({ frontendDir, project }: TextCatalogOptions): Plugin {
  const resolvedId = `\0${TEXT_CATALOG_MODULE}`;
  return {
    name: TEXT_CATALOG_PLUGIN_NAME,
    resolveId(id, importer) {
      if (id !== TEXT_CATALOG_MODULE) return undefined;
      if (this.environment.config.consumer === 'client')
        this.error(
          `${TEXT_CATALOG_PLUGIN_NAME}: ${id} is server-only and cannot be part of the client bundle; it is imported by ${importer ?? 'an unknown module'}.`
        );
      return resolvedId;
    },
    load(id) {
      if (id !== resolvedId) return undefined;
      for (const file of textCatalogFiles(frontendDir, project)) this.addWatchFile(file);
      // Parsed from a string, which the engine reads far faster than an object literal of this size.
      const json = JSON.stringify(JSON.stringify(readTextCatalog(frontendDir, project)));
      return { code: `export const TEXT_CATALOG = JSON.parse(${json});`, map: null };
    }
  };
}
