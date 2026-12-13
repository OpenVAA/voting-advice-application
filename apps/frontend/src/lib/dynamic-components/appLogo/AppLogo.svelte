<!--
@component A template part that is used to show the application's logo.

The logo is the backend's publisher logo when one is set, otherwise `staticSettings.publisherLogo` (set by an instance overlay), otherwise the OpenVAA logo. Logo files for use on a light and a dark background can be defined, and the one that suits the active mode is shown. A logo with no dark version is shown as it is, with no filter, in either mode and with `inverse`.

### Dynamic component

- Access `AppContext` to get `appCustomization`.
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

  // `darkMode` is a reactive accessor: read it as `ctx.darkMode`, never destructured.
  const ctx = getAppContext();
  const { appCustomization, t } = ctx;

  ////////////////////////////////////////////////////////////////////
  // Get logo image
  ////////////////////////////////////////////////////////////////////

  // The backend's publisher logo, otherwise the static fallback logo
  const isStaticTier = $derived(!appCustomization.current.publisherLogo?.url && !!staticSettings.publisherLogo?.url);
  const logo = $derived(isStaticTier ? staticSettings.publisherLogo : appCustomization.current.publisherLogo);
  const logoSrc = $derived(logo?.url);
  // A logo with no dark version shows its light file in both modes
  const inverseSrc = $derived(logo?.urlDark ?? logo?.url);
  const effectiveAlt = $derived(
    alt ?? appCustomization.current.publisherName ?? (isStaticTier ? t('dynamic.appName') : undefined)
  );

  // The dark file on a dark background, the light file otherwise
  const src = $derived(logoSrc && (ctx.darkMode !== inverse ? inverseSrc : logoSrc));

  ////////////////////////////////////////////////////////////////////
  // Styling
  ////////////////////////////////////////////////////////////////////

  // Create class names
  const classes = $derived.by(() => {
    let c: string;
    // Predefined sizes
    switch (size) {
      case 'sm':
        c = 'h-20';
        break;
      case 'lg':
        c = 'h-32';
        break;
      default:
        c = 'h-24';
    }
    return c;
  });
</script>

<div {...concatClass(restProps, classes)}>
  {#if src}
    <img {src} alt={effectiveAlt ?? ''} class="h-full" />
  {:else}
    {#await import('#lib/components/openVAALogo/index.ts') then { OpenVAALogo }}
      <OpenVAALogo title={effectiveAlt ?? t('common.openVAA')} {size} color={inverse ? 'primary-content' : 'neutral'} />
    {/await}
  {/if}
</div>
