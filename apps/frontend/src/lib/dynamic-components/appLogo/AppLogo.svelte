<!--
@component A template part that is used to show the application's logo.

The logo is the project's app-customization `publisherLogo` when one is set, otherwise the bundled OpenVAA logo. Logo files for use on a light and a dark background can be defined. When both are, the browser picks one by `prefers-color-scheme`, so the first server-rendered paint already shows the right one. Without a dark file the light one is shown in both schemes.

### Dynamic component

- Access `AppContext` to get `appCustomization`.

### Properties

- `alt`: The `alt` text for the logo image. If missing, the publisher name is used; the OpenVAA logo falls back to 'OpenVAA'.
- `size`: The size of the logo as one of the predefined sizes 'sm', 'md' or 'lg'. For arbitrary values, you can supply a `class` attribute, such as `class="h-[3.5rem]"`. Default: `'md'`
- Any valid attributes of a `<div>` element

### Usage

```tsx
<AppLogo size="lg"/>
```
-->

<script lang="ts">
  import { Image } from '#lib/components/image/index.ts';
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
