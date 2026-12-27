<!--
@component A template part that is used to show the application's common footer, shown on some pages.

### Dynamic component

- Accesses `appCustomization` and `appSettings` from `AppContext`.

### Settings

- `footer.showCredit`: Whether to say that the app is made with OpenVAA.

### Properties

- Any valid attributes of the `<footer>` element.

### Usage

```tsx
<Footer/>
```
-->

<script lang="ts">
  import { OpenVAALogo } from '#lib/components/openVAALogo/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { FooterProps } from './Footer.type';

  let { ...restProps }: FooterProps = $props();

  // `appSettings` is a reactive accessor and is read as `ctx.appSettings`.
  const ctx = getAppContext();
  const { appCustomization, t } = ctx;

  const showCredit = $derived(ctx.appSettings.footer.showCredit);
</script>

<footer {...concatClass(restProps, 'mt-lg pl-safelgl pr-safelgr pb-safelgb text-center small-info')}>
  {#if appCustomization.current.publisherName}
    {t('common.publishedBy', { publisher: appCustomization.current.publisherName })}
    {#if showCredit}&bull;{/if}
  {/if}
  {#if showCredit}
    {t('common.madeWithPrefix')}
    <a href="https://github.com/OpenVAA/voting-advice-application/" target="_blank"
      ><OpenVAALogo color="secondary" size="xs" /></a
    >{t('common.madeWithSuffix')}
  {/if}
</footer>
