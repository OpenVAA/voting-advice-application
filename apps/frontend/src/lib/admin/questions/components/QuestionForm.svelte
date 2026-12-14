<!--@component

# Question form

The Admin App's question editor form.

### Properties

- `mode`: `new` or `edit`.
- Any valid attributes of a `<form>` element.

### Usage

```tsx
<QuestionForm mode="new" question={null} categories={[]} counts={null} initialCategoryId={null} elections={[]} constituencies={[]} form={null} />
```
-->

<script lang="ts">
  import type { QuestionFormProps } from './QuestionForm.type';

  let {
    mode,
    question: _question,
    categories: _categories,
    counts: _counts,
    initialCategoryId: _initialCategoryId,
    elections: _elections,
    constituencies: _constituencies,
    form: _form,
    onreload: _onreload,
    ...restProps
  }: QuestionFormProps = $props();
</script>

<form {...restProps} data-mode={mode}></form>
