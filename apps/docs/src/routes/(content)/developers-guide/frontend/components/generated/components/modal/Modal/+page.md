# Modal

A modal dialog.
See `<ModalContainer>` component for more information.

### Properties

- `title`: The title of the modal
- `icon`: The name of an icon shown above the title as decoration.
- `boxClass`: Optional classes to add to the dialog box itself. Note that the basic `class` property is applied to the `<dialog>` element, which is rarely needed.
- `holdOpen`: Whether the modal refuses every close but `closeModal`, its close button included, which does nothing while it is up and reads as unavailable: it is `aria-disabled` and greyed out, and stays a tab stop. @default `false`
- Any valid properties of a `<ModalContainer>` component.

### Snippet Props

- `actions`: The action buttons to display.
- `children`: The content of the modal.

### Callbacks

- `onClose`: Callback for when the modal closes. Note that the modal may still be transitioning to `hidden`.
- `onOpen`: Callback for when the modal opens. Note that the modal may still be transitioning from `hidden`.

### Bindable functions

- `openModal`: Opens the modal
- `closeModal`: Closes the modal

### Accessibility

See the `<ModalContainer>` component documentation for more information.

### Usage

```tsx
<script lang="ts">
  let modalRef: Modal;
  let answer = $state('?');

  function setAnswer(a: string) {
    if (answer == '?') answer = a;
  }
</script>

<Button onclick={() => modalRef?.openModal()}>Open modal</Button>

<h2>Answer: {answer}</h2>

<Modal
  bind:this={modalRef}
  title="What's your answer?"
  onOpen={() => answer = '?'}
  onClose={() => setAnswer('No')}>
  <p>Click below or hit ESC to exit.</p>
  {#snippet actions()}
    <div class="flex flex-col items-center w-full max-w-md mx-auto">
      <Button onclick={() => {setAnswer('Yes'); modalRef?.closeModal();}} text="Yes" variant="main"/>
      <Button onclick={() => modalRef?.closeModal()} text="No"/>
    </div>
  {/snippet}
</Modal>
```

## Source

- Component: [apps/frontend/src/lib/components/modal/Modal.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/modal/Modal.svelte)
- Types: [apps/frontend/src/lib/components/modal/Modal.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/components/modal/Modal.type.ts)
