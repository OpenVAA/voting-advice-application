<!--@component

# Partner logo strip

The project's partner logos as one labelled list that wraps, in their stored order. The logos are already resolved for the current locale: each holds the locale's replacement image when it has one, and the locale's alt text.

- A logo with a dark image shows it when the system prefers the dark colour scheme.
- A logo with a link is a link that opens in a new tab with `rel="noopener noreferrer"`. Its accessible name is the alt, or "Partner: <host>" when the alt is empty, with the image then decorative.
- A logo with no link and an empty alt is decorative.
- Renders nothing for an empty list.

Test ids: `voter-home-partner-logos` on the list, `voter-home-partner-logo` on each item.

### Properties

- `logos`: The partner logos, resolved for the current locale.
- Any valid attributes of a `<ul>` element.

### Usage

```tsx
<PartnerLogoStrip logos={ctx.appCustomization.current.partnerLogos ?? []} class="mt-xl" />
```
-->

<script lang="ts">
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { PartnerLogo } from '#lib/contexts/app/appCustomization.type.ts';
  import type { PartnerLogoStripProps } from './PartnerLogoStrip.type';

  let { logos, ...restProps }: PartnerLogoStripProps = $props();

  const { t } = getAppContext();

  /**
   * The name of a linked logo whose alt is empty: "Partner: <host>".
   * @param href - The logo's link.
   */
  function linkLabel(href: string): string {
    let host: string;
    try {
      host = new URL(href).host;
    } catch {
      host = href;
    }
    return t('dynamic.frontPage.partnerLink', { host });
  }
</script>

{#snippet image(logo: PartnerLogo)}
  {#if logo.urlDark}
    <picture class="h-full">
      <source media="(prefers-color-scheme: dark)" srcset={logo.urlDark} />
      <img src={logo.url} alt={logo.alt} class="h-full w-auto object-contain" />
    </picture>
  {:else}
    <img src={logo.url} alt={logo.alt} class="h-full w-auto object-contain" />
  {/if}
{/snippet}

{#if logos.length > 0}
  <ul
    aria-label={t('dynamic.frontPage.partnerLogos')}
    data-testid="voter-home-partner-logos"
    {...concatClass(restProps, 'flex w-full max-w-xl list-none flex-wrap items-center justify-center gap-lg p-0')}>
    {#each logos as logo (logo.id)}
      <li class="flex h-12 max-w-[10rem] items-center sm:h-16" data-testid="voter-home-partner-logo">
        {#if logo.href}
          <a
            href={logo.href}
            target="_blank"
            rel="noopener noreferrer"
            class="flex h-full items-center"
            aria-label={logo.alt ? undefined : linkLabel(logo.href)}>
            {@render image(logo)}
          </a>
        {:else}
          {@render image(logo)}
        {/if}
      </li>
    {/each}
  </ul>
{/if}
