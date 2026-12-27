import { defaultLocaleFirst } from '#lib/i18n/projectLocales.ts';
import { projectLocales } from './projectLocales';

/**
 * The locales a project is served in, for server code that acts on another project than the request's.
 * @param projectId - The project.
 * @returns The locales, the default first, or `undefined` when they cannot be read.
 */
export async function readProjectLocales(projectId: string): Promise<Array<string> | undefined> {
  const { known, ...offered } = await projectLocales.resolve(projectId);
  return known ? defaultLocaleFirst(offered) : undefined;
}
