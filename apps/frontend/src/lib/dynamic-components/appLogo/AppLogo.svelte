<!--
@component A template part that is used to show the application's logo.

The logo is the backend's publisher logo when one is set, otherwise `staticSettings.publisherLogo` (set by an instance overlay), otherwise the OpenVAA logo. Both may hold a replacement per locale: the backend's is resolved for the request's locale by the data provider, and the static one's is chosen here from `byLocale` by the current locale. Logo files for use on a light and a dark background can be defined. When both are, the browser picks one by `prefers-color-scheme`, so the first server-rendered paint already shows the right one. Without a dark file the light one is shown in both schemes.

### Dynamic component

- Access `AppContext` to get `appCustomization` and the current `locale`.
- Read `staticSettings` to get the static fallback `publisherLogo`.

### Properties

- `alt`: The `alt` text for the logo image. If missing, the publisher name is used; failing that, the application name for the static logo or 'OpenVAA' for the OpenVAA logo.
- `inverse`: If `true`, the light and dark versions of the logo will be reversed. Set to `true` if using the logo on a dark background. Default: `false`
- `size`: The size of the logo as one of the predefined sizes 'sm', 'md' or 'lg'. For arbitrary values, you can supply a `class` attribute, such as `class="h-[3.5rem]"`. Default: `'md'`
- Any valid attributes of a `<div>` element

### Usage

```tsx
<AppLogo size="lg"/>
<div class="bg-primary">
  <AppLogo inverse/>
</div>
```
-->

<script lang="ts">
  import { staticSettings } from '@openvaa/app-shared';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { AppLogoProps } from './AppLogo.type';

  let { alt, inverse = false, size = 'md', ...restProps }: AppLogoProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const appContext = getAppContext();
  const { appCustomization, t } = appContext;

  ////////////////////////////////////////////////////////////////////
  // Get logo image
  ////////////////////////////////////////////////////////////////////

  // The backend's publisher logo, otherwise the static fallback logo
  const isStaticTier = $derived(!appCustomization.current.publisherLogo?.url && !!staticSettings.publisherLogo?.url);
  // A static replacement for the current locale is used whole, so the default's dark file never pairs with another locale's light file
  const staticLogo = $derived(
    staticSettings.publisherLogo?.byLocale?.[appContext.locale] ?? staticSettings.publisherLogo
  );
  const logo = $derived(isStaticTier ? staticLogo : appCustomization.current.publisherLogo);
  const logoSrc = $derived(logo?.url);
  const logoSrcDark = $derived(logo?.urlDark);
  const effectiveAlt = $derived(
    alt ?? appCustomization.current.publisherName ?? (isStaticTier ? t('dynamic.appName') : undefined)
  );

  // The dark file is shown in the dark scheme, or in the light one for an inverse logo
  const darkFileMedia = $derived(inverse ? '(prefers-color-scheme: light)' : '(prefers-color-scheme: dark)');

  ////////////////////////////////////////////////////////////////////
  // Styling
  ////////////////////////////////////////////////////////////////////

  const classes = $derived(size === 'sm' ? 'h-20' : size === 'lg' ? 'h-32' : 'h-24');
</script>

<div {...concatClass(restProps, classes)}>
  {#if logoSrc && logoSrcDark}
    <picture>
      <source media={darkFileMedia} srcset={logoSrcDark} />
      <img src={logoSrc} alt={effectiveAlt ?? ''} class="h-full" />
    </picture>
  {:else if logoSrc}
    <img src={logoSrc} alt={effectiveAlt ?? ''} class="h-full" />
  {:else}
    {#await import('#lib/components/openVAALogo/index.ts') then { OpenVAALogo }}
      <OpenVAALogo title={effectiveAlt ?? t('common.openVAA')} {size} color={inverse ? 'primary-content' : 'neutral'} />
    {/await}
  {/if}
</div>
