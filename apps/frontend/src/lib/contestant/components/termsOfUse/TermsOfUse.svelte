<!--
@component A utility component for displaying contestant app terms of use and privacy statement.

After the two dynamic texts it shows a section on usage data, `privacy.usageData.title` and `privacy.usageData.content.gated` or `privacy.usageData.content.free` by the consent mode (`projection.consentMode`), when `analytics.trackEvents` is on and analytics is active (`projection.active` of the app context's `analyticsPolicy`). The keys are not dynamic, so an override of the dynamic texts does not remove the section. The visitor's own Global Privacy Control signal does not hide it: the terms are the same for every user.

Last it shows a section on artificial intelligence, `privacy.aiProcessing.title` and `privacy.aiProcessing.content`, when the publisher has turned on `privacy.aiProcessing`.

### Dynamic component

Accesses `AppContext`: `appSettings` and `analyticsPolicy`.

A dynamic text shown in another language than the page carries that language as its `lang`.

### Usage

```tsx
<TermsOfUse />
```
-->

<script lang="ts">
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { overrideLang } from '#lib/i18n/overrides.ts';
  import { sanitizeHtml } from '#lib/utils/sanitize.ts';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const { t } = getComponentContext();
  // Reactive members are read off the context object, never destructured.
  const ctx = getAppContext();

  ////////////////////////////////////////////////////////////////////
  // Build content
  ////////////////////////////////////////////////////////////////////

  const registryStatement = $derived(
    t('dynamic.contestantAppPrivacy.registryStatement.content', { appName: t('dynamic.appName') })
  );
  const termsOfUse = $derived(
    t('dynamic.contestantAppPrivacy.otherTermsOfUse.content', { appName: t('dynamic.appName') })
  );
  // While analytics is not active nothing is kept, so a statement that usage is measured would be untrue.
  const showUsageData = $derived(
    ctx.appSettings.analytics.trackEvents && ctx.analyticsPolicy.current.projection.active
  );
  const showAiProcessing = $derived(ctx.appSettings.privacy?.aiProcessing === true);
</script>

{#if t('dynamic.contestantAppPrivacy.registryStatement.title') && registryStatement}
  <section>
    <h2 lang={overrideLang('dynamic.contestantAppPrivacy.registryStatement.title')}>
      {t('dynamic.contestantAppPrivacy.registryStatement.title')}
    </h2>
    <div class="prose" lang={overrideLang('dynamic.contestantAppPrivacy.registryStatement.content')}>
      {@html sanitizeHtml(registryStatement)}
    </div>
  </section>
{/if}
{#if t('dynamic.contestantAppPrivacy.otherTermsOfUse.title') && termsOfUse}
  <section>
    <h2 lang={overrideLang('dynamic.contestantAppPrivacy.otherTermsOfUse.title')}>
      {t('dynamic.contestantAppPrivacy.otherTermsOfUse.title')}
    </h2>
    <div class="prose" lang={overrideLang('dynamic.contestantAppPrivacy.otherTermsOfUse.content')}>
      {@html sanitizeHtml(termsOfUse)}
    </div>
  </section>
{/if}
{#if showUsageData}
  <section>
    <h2>{t('privacy.usageData.title')}</h2>
    <div class="prose">
      <p>
        {ctx.analyticsPolicy.current.projection.consentMode === 'gated'
          ? t('privacy.usageData.content.gated')
          : t('privacy.usageData.content.free')}
      </p>
    </div>
  </section>
{/if}
{#if showAiProcessing}
  <section data-testid="terms-ai-processing">
    <h2>{t('privacy.aiProcessing.title')}</h2>
    <div class="prose">
      <p>{t('privacy.aiProcessing.content')}</p>
    </div>
  </section>
{/if}
