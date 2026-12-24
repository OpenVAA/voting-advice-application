<!--
@component The target-language select of the language-based features (question info, argument condensation): the kit's `FormField` select with one option per offered language, by default every locale the project offers, named in the interface's language, starting on the current locale.

### Properties

- `languages`: The languages to offer. Default: the project's offered locales
- `selected`: The selected language, bindable. Default: the current locale, or the first of `languages` when it is not among them
- `name`: The name of the form element. Default: `'language'`
- `id`: The id of the select element. Default: the field's `$props.id()`
- Any attribute a `FormField` passes on to its control

### Usage

```tsx
<LanguageSelector bind:selected={targetLanguage} />
```
-->

<script lang="ts">
  import { FormField } from '#lib/admin/components/formField/index.ts';
  import { localeName } from '#lib/admin/utils/localeNames.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import type { LanguageSelectorProps } from './LanguageSelector.type';

  // `locale` here is the i18n plain-string locale from ComponentContext, not the AppContext reactive accessor of the same name; read it off `ctx` either way.
  const ctx = getComponentContext();
  const { locales, t } = ctx;
  const locale = ctx.locale;

  let {
    languages,
    selected = $bindable(!languages || languages.includes(locale) ? locale : languages[0]),
    name = 'language',
    ...restProps
  }: LanguageSelectorProps = $props();
</script>

<FormField
  {...restProps}
  type="select"
  label={t('adminApp.languageFeatures.targetLanguage.label')}
  hint={t('adminApp.languageFeatures.targetLanguage.help')}
  {name}
  bind:value={selected}>
  {#each languages ?? locales as l (l)}
    <option value={l}>{localeName(l, ctx.locale)}</option>
  {/each}
</FormField>
