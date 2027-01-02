<!--
@component Display either an image or a initials-based avatar for an entity. The color of the initials background is based on the entity's color or the base shade that shows on the surface by default. If the color is specified, it should be dark enough, because the `primary-content` color is used for the text.

### Properties

- `entity`: The entity for which to display the avatar, or what of one the avatar shows: a name, and a short name, an image and a colour where there are any.
- `size`: The size of the avatar. Default: `'md'`
- `linkFullImage`: Whether to link the thumbnail to the full image. Default: `false`
- Any valid attributes of a `<figure>` element

### Usage

```tsx
<Avatar entity={candidate} size="lg" linkFullImage/>
```
-->

<script lang="ts">
  import { Image } from '#lib/components/image/index.ts';
  import { getComponentContext } from '#lib/contexts/component/index.ts';
  import { concatClass } from '#lib/utils/components.ts';
  import { isWrappedOrEntity, unwrapEntity } from '#lib/utils/entities.ts';
  import { abbreviate } from '#lib/utils/text/abbreviate.ts';
  import type { Image as ImageType } from '@openvaa/data';
  import type { AvatarProps, AvatarSubject } from './Avatar.type';

  let { entity, size = 'md', linkFullImage = false, ...restProps }: AvatarProps = $props();

  ////////////////////////////////////////////////////////////////////
  // Get contexts
  ////////////////////////////////////////////////////////////////////

  const { t } = getComponentContext();

  ////////////////////////////////////////////////////////////////////
  // Parse properties and create styles
  ////////////////////////////////////////////////////////////////////

  /** What is shown: the entity inside its wrappers, or the subject as given. */
  const subject: AvatarSubject = $derived(isWrappedOrEntity(entity) ? unwrapEntity(entity).entity : entity);
  const imageUrl = $derived(subject.image?.url);
  // Both start over whenever the entity's image changes, so a reused Avatar never keeps a previous image's fallback. They are deriveds that the load handlers overwrite.
  let imageStatus: 'error' | 'loading' | 'loaded' = $derived.by(() => {
    void imageUrl;
    return 'loading';
  });
  // The thumbnail rendition is asked for first; when it cannot be served, the original is tried once before the initials.
  let imageFormat: 'thumbnail' | undefined = $derived.by(() => {
    void imageUrl;
    return 'thumbnail';
  });

  let avatarData = $derived.by(() => {
    let classes: string;
    let image: ImageType | null;
    let initials: string | null = null;
    let initialsClasses: string = '';
    let styles: string;

    const { color = null, name, shortName = '' } = subject;
    image = subject.image ?? null;
    classes = size === 'sm' ? 'size-touch' : 'w-[3.125rem] h-[3.125rem]';
    classes += ' shrink-0 overflow-hidden flex justify-center items-center';
    styles = '';

    if (image && imageStatus !== 'error') {
      classes += ' rounded-md';
    } else {
      classes += ' rounded-full';

      // Set custom color (if we have an image, these are not needed)
      if (color?.normal) {
        styles += ` --bg-color: ${color.normal};`;
        classes += ' bg-[var(--bg-color)] text-primary-content';
        if (color.dark) {
          styles += ` --bg-color-dark: ${color.dark};`;
          classes += ' dark:bg-[var(--bg-color-dark)]';
        }
      } else {
        // The base shade that shows on the surface
        classes += ' bg-(--ghost-fill,var(--color-base-300))';
      }

      // Set initials
      initialsClasses = 'avatar placeholder text-center';
      // Use shortName if it's short enough
      initials = shortName && shortName.length <= 6 ? shortName : abbreviate(name);
      switch (initials.length) {
        case 1:
        case 2:
          initialsClasses += ' text-2xl';
          break;
        case 3:
        case 4:
          initialsClasses += ' text-xl';
          break;
        case 5:
        case 6:
          initialsClasses += ' text-md';
          break;
        default:
          initialsClasses += ' text-sm';
      }
    }

    return { classes, styles, image, initials, initialsClasses, name };
  });

  ////////////////////////////////////////////////////////////////////
  // Functions
  ////////////////////////////////////////////////////////////////////

  function handleImgError(): void {
    if (imageFormat === 'thumbnail' && avatarData.image?.formats?.thumbnail) {
      imageFormat = undefined;
      return;
    }
    imageStatus = 'error';
  }

  function handleImgLoad(): void {
    imageStatus = 'loaded';
  }
</script>

<figure {...concatClass(restProps, avatarData.classes)} style={avatarData.styles}>
  {#if avatarData.image && imageStatus !== 'error'}
    {#if linkFullImage}
      <a
        href={avatarData.image.url}
        target="_blank"
        title={t('common.showFullImage')}
        aria-label={t('common.showFullImage')}
        class="h-full w-full">
        <Image
          image={avatarData.image}
          format={imageFormat}
          class="border-base-300 border-md h-full w-full object-cover"
          alt={avatarData.name}
          onload={handleImgLoad}
          onerror={handleImgError}
          data-testid="image-img" />
      </a>
    {:else}
      <Image
        image={avatarData.image}
        format={imageFormat}
        class="border-base-300 border-md h-full w-full object-cover"
        alt={avatarData.name}
        onload={handleImgLoad}
        onerror={handleImgError}
        data-testid="image-img" />
    {/if}
  {:else}
    <div class={avatarData.initialsClasses}>{avatarData.initials}</div>
  {/if}
</figure>
