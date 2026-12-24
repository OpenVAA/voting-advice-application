<!--
@component Display an `@openvaa/data: Image` object, in its dark variant when it has one and the system prefers the dark colour scheme. The variant is chosen by the browser through a `<picture>`, so the first server-rendered paint is already the right one. The `<picture>` generates no box: the `<img>` is laid out as a child of the parent element.

### Properties

- `image`: The `Image` object to display.
- `format`: The preferred format of the image. The default one will be used if the format is not defined or not available.
- `alt`: The alt text. When it is absent or empty, the image object's own `alt` is used, and without that the image is decorative.
- Any valid attributes of an `<img>` element

### Usage

```tsx
<Image image={candidate.image} format="thumbnail" onload={() => console.info('Loaded!')}/>
```
-->

<script lang="ts">
  import { getImageUrl } from '#lib/utils/image.ts';
  import type { ImageProps } from './Image.type';

  let { image, format, alt, ...restProps }: ImageProps = $props();

  const src = $derived(getImageUrl({ image, format }));
  const srcDark = $derived(getImageUrl({ image, format, dark: true }));
</script>

<picture class="contents">
  {#if srcDark !== src}
    <source media="(prefers-color-scheme: dark)" srcset={srcDark} />
  {/if}
  <img {...restProps} alt={alt || (image.alt ?? '')} {src} />
</picture>
