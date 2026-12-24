<!--
@component Display a poster that fills the width of its container, or in a container that centers its items is no wider than its file. It shows its dark variant when the system prefers the dark colour scheme. The variant is chosen by the browser, so the first server-rendered paint is already the right one.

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
  import { Image } from '#lib/components/image/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import type { PosterImageProps } from './PosterImage.type';

  let { src, srcDark, alt, ...restProps }: PosterImageProps = $props();
</script>

<!-- The box a parent lays out: in a column that centers its items, the poster is no wider than its file. -->
<div>
  <Image
    image={{ url: src, urlDark: srcDark }}
    alt={alt ?? ''}
    {...concatClass(restProps, 'max-h-[40vh] w-full object-cover')} />
</div>
