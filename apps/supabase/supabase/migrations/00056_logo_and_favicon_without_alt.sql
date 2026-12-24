--------------------------------------------------------------------------------
-- A stored publisher logo or favicon has no `alt`
--
-- WHAT IT ADDS. Nothing.
--
-- WHAT IT CHANGES. In public.app_settings.customization, a `publisherLogo` or `favicon` object that holds an `alt` loses that member. The stored-customization schema of @openvaa/app-shared refuses an `alt` in either, so the application would drop the whole image and refuse a save of it: the logo's accessible name is the publisher name, and a favicon has none. The table's triggers run on each changed row, so its updated_at is set and one `customization.write` audit row with no actor names the changed members.
--
-- WHAT IT LEAVES. Every row that holds no such `alt`; every other member of the two images and of the customization, the localized `alt` of the posters, the share image, the partner logos and the page images included; every table, policy, trigger and function.
--------------------------------------------------------------------------------
UPDATE public.app_settings
SET
  customization = customization || (
    SELECT
      jsonb_object_agg(m.key, m.value - 'alt')
    FROM
      jsonb_each(customization) AS m (key, value)
    WHERE
      m.key IN ('publisherLogo', 'favicon')
      AND jsonb_typeof(m.value) = 'object'
  )
WHERE
  customization #> '{publisherLogo,alt}' IS NOT NULL
  OR customization #> '{favicon,alt}' IS NOT NULL;
