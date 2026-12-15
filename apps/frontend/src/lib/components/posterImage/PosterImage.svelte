<!--
@component Display a poster across the width of its container, in its dark variant when the system prefers the dark colour scheme. The variant is chosen by the browser, so the first server-rendered paint is already the right one.

### Properties

- `src`: The address of the poster.
- `srcDark`: The address of the poster in the dark colour scheme. When it is not given, `src` is shown in both.
- `alt`: The description of the poster, for a poster that carries content. When it is absent or empty, the poster is decorative and its `alt` is empty.
- Any valid attributes of an `<img>` element other than `src` and `alt`.

### Usage

```tsx
<PosterImage src="/images/hero.png" srcDark="/images/hero-dark.png" />
<PosterImage src={poster.url} alt={poster.alt} />
```
-->

<script lang="ts">
  import { concatClass } from '#lib/utils/components.ts';
  import type { PosterImageProps } from './PosterImage.type';

  let { src, srcDark, alt, ...restProps }: PosterImageProps = $props();
</script>

<picture>
  {#if srcDark}
    <source media="(prefers-color-scheme: dark)" srcset={srcDark} />
  {/if}
  <img {...concatClass(restProps, 'max-h-[40vh] w-full object-cover')} {src} alt={alt ?? ''} />
</picture>
