import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defaultLocaleCode, staticSettings } from '@openvaa/app-shared';
import { assertSupportedLocalesCompiled, instanceInlangProject } from './scripts/i18n/instanceMessages.ts';
import type { CompilerOptions } from '@inlang/paraglide-js';

const frontendDir = fileURLToPath(new URL('./', import.meta.url));
const repoRoot = fileURLToPath(new URL('../../', import.meta.url));

const compiledLocales: Array<string> = JSON.parse(
  readFileSync(new URL('./project.inlang/settings.json', import.meta.url), 'utf8')
).locales;

// Both the build and the compile script load this module, so the check runs before every compile.
assertSupportedLocalesCompiled({ supportedLocales: staticSettings.supportedLocales, compiledLocales });

/**
 * The Paraglide compiler options, shared by the Vite plugin in `vite.config.ts` and `scripts/compile-paraglide.ts`, so a job that compiles the messages without a frontend build produces what the app ships. The paths resolve against the working directory, `apps/frontend`.
 *
 * The project is the frontend's own `./project.inlang` unless the overlay directory's `messages/` holds `<locale>.json` files (the overlay directory is the repository's `instance/` unless `OPENVAA_INSTANCE_DIR` names another; see `instanceDir.js`), or the default locale of `staticSettings.supportedLocales` is not that project's `baseLocale`. Then it is a generated project. In it, each frontend catalogue file that holds a key an instance file overrides is replaced by a merged copy under `.instance/messages/`, with the instance messages, validated against the frontend catalogue, in place, so an instance message overrides the frontend message of the same key in that locale; each downstream message namespace the instance files open (keys beginning `ext.`) is added as a catalogue file of its own in every compiled locale (see `instanceInlangProject`).
 *
 * The base locale is the static default. It is the messages' fallback and the locale outside a request. Which locale a request is served in, and which locale is served without a prefix, is decided per project at run time by the `custom-project` strategy (`src/lib/i18n/strategy.ts`); `baseLocale` answers only when that strategy does not.
 *
 * Loading this module also fails when `staticSettings.supportedLocales` offers a locale that has no compiled catalogue.
 */
export const PARAGLIDE_OPTIONS: CompilerOptions = {
  project: instanceInlangProject({
    frontendDir,
    repoRoot,
    defaultLocale: defaultLocaleCode(staticSettings.supportedLocales)
  }),
  outdir: './src/lib/paraglide',
  strategy: ['custom-project', 'baseLocale']
};
