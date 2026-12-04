<!--
@component A template part that is used to show the application's logo.

The logo is the backend's publisher logo when one is set, otherwise `staticSettings.logo` (set by an instance overlay), otherwise the OpenVAA logo. Logo files for use on a light and a dark background can be defined, and the one that suits the active mode is shown. A logo with no dark version is shown as it is, with no filter, in either mode and with `inverse`.

### Dynamic component

- Access `AppContext` to get `appCustomization`.
- Read `staticSettings` to get the static fallback `logo`.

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

  const { appCustomization, darkMode, t } = getAppContext();

  ////////////////////////////////////////////////////////////////////
  // Get logo image
  ////////////////////////////////////////////////////////////////////

  // The backend's publisher logo, otherwise the static fallback logo
  const isStaticTier = $derived(!appCustomization.current.publisherLogo?.url && !!staticSettings.logo?.url);
  const logo = $derived(isStaticTier ? staticSettings.logo : appCustomization.current.publisherLogo);
  const logoSrc = $derived(logo?.url);
  // A logo with no dark version shows its light file in both modes
  const inverseSrc = $derived(logo?.urlDark ?? logo?.url);
  const effectiveAlt = $derived(
    alt ?? appCustomization.current.publisherName ?? (isStaticTier ? t('dynamic.appName') : undefined)
  );

  // Check dark mode and select logo file
  const src = $derived.by(() => {
    if (logoSrc) {
      if (inverseSrc) {
        // If we have both the normal and inverseSrc defined, select one of them
        return (darkMode.current && !inverse) || (!darkMode.current && inverse) ? inverseSrc : logoSrc;
      } else {
        // Runs only for an empty `urlDark`, which `??` keeps; the classes below then add the filter
        return logoSrc;
      }
    }
    return undefined;
  });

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
    // Invert filter, applied only to a logo whose `urlDark` is empty
    if (logoSrc && !inverseSrc) c += inverse ? ' invert dark:invert-0' : ' dark:invert';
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
