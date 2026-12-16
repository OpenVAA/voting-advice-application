<!--
@component A template part that language selection options for the navigation menu if these are available.

### Dynamic component

- Offers the app context's `locales`, the project's offered locales, each linking to the current page in that locale by the project's routing (`#lib/i18n/routing.ts`): the project's default locale is served without a prefix. Each item reloads the document.

### Usage

```tsx
<LanguageSelection/>
```
-->

<script lang="ts">
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { NavGroup, NavItem } from '#lib/dynamic-components/navigation/index.ts';
  import { localizeHref } from '#lib/i18n/routing.ts';
  import { assertTranslationKey } from '#lib/i18n/utils/assertTranslationKey.ts';
  import { page } from '$app/state';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const ctx = getAppContext();
  const { locales, t } = ctx;
  // locale is a reactive accessor — read via ctx.locale, never destructure.
  const currentLocale = $derived(ctx.locale);
</script>

<!-- Only show the language selection if there are multiple locales to choose from -->
{#if locales.length > 1}
  <NavGroup title={t('common.language.select')} data-testid="lang-selector">
    {#each locales as loc}
      <NavItem
        data-sveltekit-reload
        href={localizeHref(page.url.pathname, { locale: loc })}
        icon="language"
        text={t(assertTranslationKey(`lang.${loc}`))}
        disabled={loc === currentLocale} />
    {/each}
  </NavGroup>
{/if}
