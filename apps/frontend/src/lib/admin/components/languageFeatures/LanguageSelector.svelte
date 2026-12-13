<!--
@component Reusable component for selecting target language for language-based features (question info, argument condensation, etc.). Automatically selected if only one language is available.

### Properties

- `selected`: The selected language value.
- `name`: The name of the form element. Default: `'language'`
- `id`: The id of the select element.
- `options`: The available language options.
- Any valid attributes of a `Select` component

### Usage

```tsx
<LanguageSelector bind:selected={targetLanguage} />
```
-->

<script lang="ts">
  import { Select } from '#lib/components/select/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { assertTranslationKey } from '#lib/i18n/utils/index.ts';
  import type { LanguageSelectorProps } from './LanguageSelector.type';

  // `locale` here is the i18n plain-string locale from ComponentContext, not the AppContext reactive accessor of the same name; read it off `ctx` either way.
  const ctx = getComponentContext();
  const { locales, t } = ctx;
  const locale = ctx.locale;

  let { selected = $bindable(locale), name = 'language', id, ..._restProps }: LanguageSelectorProps = $props();

  const uid = $props.id();
  const effectiveId = $derived(id ?? uid);

  const options = $derived(
    locales.map((l) => ({
      id: l,
      label: t(assertTranslationKey(`lang.${l}`))
    }))
  );
</script>

<div class="w-full">
  <label for={effectiveId} class="label">
    {t('adminApp.languageFeatures.targetLanguage.label')}
  </label>
  <!-- bind: keep — Pattern 2: Select.selected is $bindable('') -->
  <Select id={effectiveId} {name} bind:selected {options} class="max-w-none" autocomplete="off" />
  <div class="mt-md text-secondary text-sm">
    {t('adminApp.languageFeatures.targetLanguage.help')}
  </div>
</div>
