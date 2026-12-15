import fs from 'node:fs';
import path from 'node:path';

/**
 * The options of {@link assertCompiledMessages}. Relative paths resolve against the working directory, as Paraglide's own do.
 */
export interface CompiledMessagesOptions {
  /** The Paraglide output directory, which holds `messages/_index.js`. */
  outdir: string;
  /** The inlang project the output was compiled from, whose `settings.json` lists the plugin modules. */
  project: string;
}

/**
 * Matches an `export` statement that exports a name: `export * from …` (message modules), `export { a as "b" }` (locale modules), or an exported declaration. `export {}` does not match.
 */
const MESSAGE_EXPORT =
  /^export\s+(?:\*\s+(?:as\s+\S+\s+)?from\s|\{\s*[^\s}]|(?:async\s+)?(?:const|let|var|function\*?)\s)/m;

/**
 * Asserts that a Paraglide compilation produced messages. When the inlang plugins in the project's `modules` cannot be loaded, Paraglide only warns and writes a message index that exports nothing, and a build on it succeeds. A local entry is a vendored bundle beside `project.inlang/`, in `i18n-plugins/`, read from disk; a URL entry is fetched from its host unless `<project>/cache/` already holds it. Failing here keeps such an output out of every build and every cache. The check reads the message index only, so it holds for both output structures, `message-modules` and `locale-modules`.
 * @param options - See {@link CompiledMessagesOptions}.
 * @throws If `messages/_index.js` is missing or exports no message; the error names the outdir, the plugin modules and the remedy for local or URL modules.
 */
export function assertCompiledMessages({ outdir, project }: CompiledMessagesOptions): void {
  const indexPath = path.resolve(outdir, 'messages', '_index.js');
  const index = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf8') : '';
  if (MESSAGE_EXPORT.test(index)) return;
  const projectDir = path.resolve(project);
  const modules = pluginModules(projectDir);
  const localModules = modules.filter((entry) => !URL_SCHEME.test(entry));
  const head = `Paraglide compiled no message into ${path.resolve(outdir)}: ${indexPath} exports nothing.`;
  if (localModules.length > 0) {
    // inlang resolves a local module path against the parent of the `.inlang` folder.
    const files = localModules.map((entry) => path.resolve(path.dirname(projectDir), entry));
    throw new Error(
      [
        head,
        `The project ${projectDir} loads its plugins from the vendored files: ${files.join(', ')}.`,
        'When the vendored plugin bundles are missing or unreadable, Paraglide prints a PluginImportError warning and compiles an empty catalogue.',
        'Restore them from git with `git restore --source=HEAD -- apps/frontend/i18n-plugins/` (or `git checkout -- <path>` for one file), check their SHA-256 against apps/frontend/i18n-plugins/PROVENANCE.json, and compile again.'
      ].join('\n')
    );
  }
  throw new Error(
    [
      head,
      `The project ${projectDir} loads its plugins from: ${modules.join(', ') || '(none listed)'}.`,
      'When they cannot be fetched, Paraglide prints a PluginImportError warning and compiles an empty catalogue.',
      `Make the plugin URLs reachable, or restore a populated ${path.join(projectDir, 'cache')} (project.inlang/cache), and compile again.`
    ].join('\n')
  );
}

/** A `modules` entry with a scheme, such as `https:`, is a URL; any other entry is a file path. */
const URL_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

function pluginModules(projectDir: string): Array<string> {
  try {
    const settings = JSON.parse(fs.readFileSync(path.join(projectDir, 'settings.json'), 'utf8'));
    return Array.isArray(settings.modules) ? settings.modules.map(String) : [];
  } catch {
    return [];
  }
}
