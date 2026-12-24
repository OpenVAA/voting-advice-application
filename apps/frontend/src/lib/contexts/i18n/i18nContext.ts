import { getLocale, getProjectLocales, t, translate } from '#lib/i18n/index.ts';
import { defineContext } from '../utils/defineContext';
import type { I18nContext } from './i18nContext.type';

const context = defineContext<I18nContext>('I18n');

export function getI18nContext() {
  return context.get();
}

/**
 * Initialize and return the context. This must be called before `getI18nContext()` and cannot be called twice.
 * @returns The context object
 */
export function initI18nContext(): I18nContext {
  return context.init(() => ({
    locale: getLocale(),
    // The project's offered locales, fixed at context init: a plain value, so destructuring it is safe (see the Context Destructuring Rule).
    locales: [...getProjectLocales()],
    t,
    translate
  }));
}
