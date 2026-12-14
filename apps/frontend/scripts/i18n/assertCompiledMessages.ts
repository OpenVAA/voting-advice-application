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
 * Asserts that a Paraglide compilation produced messages. When the inlang plugins in the project's `modules` cannot be loaded (they are fetched from a CDN unless `project.inlang/cache/` already holds them), Paraglide only warns and writes a message index that exports nothing, and a build on it succeeds. Failing here keeps such an output out of every build and every cache. The check reads the message index only, so it holds for both output structures, `message-modules` and `locale-modules`.
 * @param options - See {@link CompiledMessagesOptions}.
 * @throws If `messages/_index.js` is missing or exports no message; the error names the outdir, the plugin modules and the remedy.
 */
export function assertCompiledMessages({ outdir, project }: CompiledMessagesOptions): void {
  const indexPath = path.resolve(outdir, 'messages', '_index.js');
  const index = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf8') : '';
  if (MESSAGE_EXPORT.test(index)) return;
  const projectDir = path.resolve(project);
  throw new Error(
    [
      `Paraglide compiled no message into ${path.resolve(outdir)}: ${indexPath} exports nothing.`,
      `The project ${projectDir} loads its plugins from: ${pluginModules(projectDir).join(', ') || '(none listed)'}.`,
      'When they cannot be fetched, Paraglide prints a PluginImportError warning and compiles an empty catalogue.',
      `Make the plugin URLs reachable, or restore a populated ${path.join(projectDir, 'cache')} (project.inlang/cache), and compile again.`
    ].join('\n')
  );
}

function pluginModules(projectDir: string): Array<string> {
  try {
    const settings = JSON.parse(fs.readFileSync(path.join(projectDir, 'settings.json'), 'utf8'));
    return Array.isArray(settings.modules) ? settings.modules.map(String) : [];
  } catch {
    return [];
  }
}
