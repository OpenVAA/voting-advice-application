import { getI18nContext } from '../i18n';
import { defineContext } from '../utils/defineContext';
import type { I18nContext } from '../i18n';
import type { ComponentContext } from './componentContext.type';

const context = defineContext<ComponentContext>('Component');

/**
 * Svelte 5 class implementation of the component context. It forwards the i18n surface.
 *
 * Spread-safety (load-bearing): `appContext` reads members off `componentCtx`, and an object spread copies only OWN-enumerable properties — Svelte 5 compiles `$state`/`$derived` class fields to private backing + PROTOTYPE accessors, which a spread silently drops (verified). The i18n members (`locale`/`locales`/`t`/`translate`) are therefore copied as OWN properties in the constructor via `Object.assign(this, getI18nContext())`.
 * They are STABLE references (CLAUDE.md): `locale` is constant within a page lifecycle and `t`/`translate`/`locales` are plain values, so a one-time own-property copy is sufficient.
 */
export class ComponentContextProvider implements ComponentContext {
  // i18n surface — declared with definite-assignment; populated as OWN properties in the constructor (spread-safe) via `Object.assign(this, getI18nContext())`.
  locale!: string;
  locales!: ReadonlyArray<string>;
  t!: I18nContext['t'];
  translate!: I18nContext['translate'];

  constructor() {
    // Copy the i18n members as OWN properties so `{ ...componentCtx }` carries them.
    Object.assign(this, getI18nContext());
  }
}

export function getComponentContext() {
  return context.get();
}

/**
 * Initialize and return the context. This must be called before `getComponentContext()` and cannot be called twice.
 * @returns The context object
 */
export function initComponentContext(): ComponentContext {
  return context.init(() => new ComponentContextProvider());
}
