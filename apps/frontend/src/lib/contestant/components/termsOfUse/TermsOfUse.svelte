<!--
@component A utility component for displaying the Contestant App's registry statement and its other terms of use.

Usage data is never part of the terms: accepting them allows nothing about it. The Contestant App's usage-data notice and choice are the separate opt-in (`UsageDataOptIn`) under the terms in the terms-of-use gate, and the notice on the Contestant privacy page.

### Dynamic component

Accesses `ComponentContext` for the translations.

### Usage

```tsx
<TermsOfUse />
```
-->

<script lang="ts">
  import { getComponentContext } from '$lib/contexts/component';
  import { sanitizeHtml } from '$lib/utils/sanitize';

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const { t } = getComponentContext();

  ////////////////////////////////////////////////////////////////////
  // Build content
  ////////////////////////////////////////////////////////////////////

  const registryStatement = $derived(
    t('dynamic.contestantAppPrivacy.registryStatement.content', { appName: t('dynamic.appName') })
  );
  const termsOfUse = $derived(
    t('dynamic.contestantAppPrivacy.otherTermsOfUse.content', { appName: t('dynamic.appName') })
  );
</script>

{#if t('dynamic.contestantAppPrivacy.registryStatement.title') && registryStatement}
  <section>
    <h2>{t('dynamic.contestantAppPrivacy.registryStatement.title')}</h2>
    <div class="prose">
      {@html sanitizeHtml(registryStatement)}
    </div>
  </section>
{/if}
{#if t('dynamic.contestantAppPrivacy.otherTermsOfUse.title') && termsOfUse}
  <section>
    <h2>{t('dynamic.contestantAppPrivacy.otherTermsOfUse.title')}</h2>
    <div class="prose">
      {@html sanitizeHtml(termsOfUse)}
    </div>
  </section>
{/if}
