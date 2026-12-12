# TermsOfUseForm

Show the terms of use along with a checkbox for accepting them.

### Dynamic component

Accesses `ContestantContext`.

### Properties

- `termsAccepted`: Bindable: Whether the terms are accepted. Default: `false`
- `focus`: Function to set focus to the checkbox that accepts the terms, called through `bind:this`.
- Any valid attributes of a `<section>` element

### Usage

```tsx
<script lang="ts">
  let termsAccepted: boolean;
</script>
<TermsOfUseForm bind:termsAccepted/>
```

## Source

- Component: [apps/frontend/src/lib/contestant/components/termsOfUse/TermsOfUseForm.svelte](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/components/termsOfUse/TermsOfUseForm.svelte)
- Types: [apps/frontend/src/lib/contestant/components/termsOfUse/TermsOfUseForm.type.ts](https://github.com/OpenVAA/voting-advice-application/blob/main/apps/frontend/src/lib/contestant/components/termsOfUse/TermsOfUseForm.type.ts)
