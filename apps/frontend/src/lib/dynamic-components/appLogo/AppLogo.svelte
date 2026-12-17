<!--
@component A template part that is used to show the application's logo.

The logo is the project's app-customization `publisherLogo` when one is set, otherwise the bundled OpenVAA logo. Logo files for use on a light and a dark background can be defined, and the one that suits the active mode is shown. A logo with no dark version is shown as it is, with no filter, in either mode and with `inverse`.

### Dynamic component

- Access `AppContext` to get `appCustomization`.

### Properties

- `alt`: The `alt` text for the logo image. If missing, the publisher name is used; the OpenVAA logo falls back to 'OpenVAA'.
- `inverse`: If `true`, the light and dark versions of the logo will be reversed. Set to `true` if using the logo on a dark background. Default: `false`
- `size`: The size of the logo as one of the predefined sizes 'sm', 'md' or 'lg'. For arbitrary values, you can supply a `class` attribute, such as `class="h-[3.5rem]"`. Default: `'md'`
- Any valid attributes of a `<div>` element

### Usage

```tsx
<AppLogo size="lg"/>
```
-->

<script lang="ts">
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { AppLogoProps } from './AppLogo.type';

  let { alt, size = 'md', ...restProps }: AppLogoProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const { appCustomization, t } = getAppContext();

  ////////////////////////////////////////////////////////////////////
  // Get logo image
  ////////////////////////////////////////////////////////////////////

  const logo = $derived(appCustomization.current.publisherLogo);
  const logoSrc = $derived(logo?.url);
  // A logo with no dark version shows its light file in both modes
  const inverseSrc = $derived(logo?.urlDark ?? logo?.url);
  const effectiveAlt = $derived(alt ?? appCustomization.current.publisherName);

  ////////////////////////////////////////////////////////////////////
  // Styling
  ////////////////////////////////////////////////////////////////////

  const classes = $derived(size === 'sm' ? 'h-20' : size === 'lg' ? 'h-32' : 'h-24');
</script>

<div {...concatClass(restProps, classes)}>
  {#if logoSrc}
    <Image
      image={{ url: logoSrc, urlDark: logo?.urlDark }}
      alt={effectiveAlt ?? ''}
      class="h-full max-w-full object-contain object-left" />
  {:else}
    {#await import('#lib/components/openVAALogo/index.ts') then { OpenVAALogo }}
      <OpenVAALogo
        title={effectiveAlt ?? t('common.openVAA')}
        {size}
        class="max-w-full"
        preserveAspectRatio="xMinYMid meet"
        color="neutral" />
    {/await}
  {/if}
</div>
