<!--@component

# Question export dialog

The dialog that exports every category and question of the project as one file: the shared `ExportDialog` over the question description.

### Properties

- The properties of the shared `ExportDialog`, apart from `description`.
- `counts`: the project's numbers of categories and questions.

### Callbacks

- `onExported`: called with the file's name, its counts and the images it leaves out once the download has started.

### Events

- `adminQuestions_exported`: sent with the chosen file format as `format` once the download has started.

### Bindable functions

- `openModal`: reads the export and opens the dialog.

### Usage

```tsx
<ExportDialog
  bind:this={exportDialog}
  {postAction}
  locales={projectLocales()}
  counts={{ categories: 3, questions: 24 }}
  onExported={showExported}
  data-testid="admin-export-dialog" />
```
-->

<script lang="ts">
  import { ExportDialog } from '#lib/admin/collections/import/components/index.ts';
  import { getAppContext } from '#lib/contexts/app/index.ts';
  import { QUESTION_TRANSFER } from '../questionTransfer';
  import type { QuestionInterchange } from '@openvaa/app-shared';
  import type { ExportOutcome } from '#lib/admin/collections/import/components/index.ts';
  import type { ExportDialogProps } from './ExportDialog.type';

  let { onExported, ...restProps }: ExportDialogProps = $props();

  // `track` is a stable reference.
  const { track } = getAppContext();

  let dialog: ExportDialog | undefined = $state();

  /** Read the export and open the dialog. */
  export function openModal(): void {
    dialog?.openModal();
  }

  function handleExported({ fileName, fileFormat, reply }: ExportOutcome): void {
    track('adminQuestions_exported', { format: fileFormat });
    const { question_categories, questions } = reply.document as QuestionInterchange;
    onExported?.({
      fileName,
      categories: question_categories.length,
      questions: questions.length,
      imageCount: reply.imageCount
    });
  }
</script>

<!-- bind: keep — dialog is a $state single ref; openModal opens it imperatively -->
<ExportDialog {...restProps} bind:this={dialog} description={QUESTION_TRANSFER} onExported={handleExported} />
