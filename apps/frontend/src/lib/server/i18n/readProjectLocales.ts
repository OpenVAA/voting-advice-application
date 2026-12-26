import { projectLocales } from './projectLocales';

/**
 * The locales a project is served in, for server code that acts on another project than the request's.
 * @param projectId - The project.
 * @returns The locales, the default first, or `undefined` when they cannot be read.
 */
export async function readProjectLocales(projectId: string): Promise<Array<string> | undefined> {
  const { defaultLocale, locales, known } = await projectLocales.resolve(projectId);
  return known ? [defaultLocale, ...locales.filter((locale) => locale !== defaultLocale)] : undefined;
}
