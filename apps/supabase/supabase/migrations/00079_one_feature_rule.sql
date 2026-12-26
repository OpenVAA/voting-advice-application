--------------------------------------------------------------------------------
-- Forward migration: one rule says whether a project may use a feature.
--
-- WHAT IT CHANGES.
-- - private.feature_allowed answers from project_allowed_features, so the features of a plan and its extras are read in one place.
-- - account_access_mail_settings asks private.feature_allowed whether the mails carry the project's look, and the service role, which runs it, may execute that function.
--
-- WHAT IT LEAVES. Every answer: both functions answer as before.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.feature_allowed (p_project_id uuid, p_feature text) RETURNS boolean LANGUAGE sql STABLE
SET
  search_path = '' AS $$
  SELECT COALESCE(p_feature = ANY (public.project_allowed_features(p_project_id)), true);
$$;

GRANT
EXECUTE ON FUNCTION private.feature_allowed (uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.account_access_mail_settings (p_project_id uuid) RETURNS jsonb LANGUAGE plpgsql STABLE
SET
  search_path = '' AS $$
BEGIN
  RETURN (
    SELECT
      jsonb_build_object(
        'defaultLocale', pr.default_locale,
        'locales', to_jsonb(pr.locales),
        'overrides', COALESCE(
          (
            SELECT jsonb_object_agg(o.key, o.strings)
            FROM (
              SELECT
                t.key,
                (
                  SELECT jsonb_object_agg(m.key, m.value)
                  FROM jsonb_each(t.value) m
                  WHERE jsonb_typeof(m.value) = 'string'
                ) AS strings
              FROM
                public.app_settings s,
                jsonb_each(
                  CASE
                    WHEN jsonb_typeof(s.customization -> 'translationOverrides') = 'object' THEN s.customization -> 'translationOverrides'
                    ELSE '{}'::jsonb
                  END
                ) t
              WHERE
                s.project_id = pr.id
                AND (t.key = 'dynamic.appName' OR t.key LIKE 'accountAccess.%')
                AND jsonb_typeof(t.value) = 'object'
            ) o
            WHERE o.strings IS NOT NULL
          ),
          '{}'::jsonb
        ),
        'branding', (
          SELECT
            jsonb_build_object(
              'lightTheme', CASE WHEN jsonb_typeof(b.customization #> '{theme,light}') = 'object' THEN b.customization #> '{theme,light}' END,
              'lightLogoPath', CASE WHEN jsonb_typeof(b.customization #> '{publisherLogo,path}') = 'string' THEN b.customization #> '{publisherLogo,path}' END,
              'lightLogoPathByLocale', COALESCE(
                (
                  SELECT jsonb_object_agg(l.key, l.value -> 'path')
                  FROM jsonb_each(
                    CASE
                      WHEN jsonb_typeof(b.customization #> '{publisherLogo,byLocale}') = 'object' THEN b.customization #> '{publisherLogo,byLocale}'
                      ELSE '{}'::jsonb
                    END
                  ) l
                  WHERE jsonb_typeof(l.value -> 'path') = 'string'
                ),
                '{}'::jsonb
              )
            )
          FROM (
            SELECT (
              SELECT s.customization
              FROM public.app_settings s
              WHERE
                s.project_id = pr.id
                AND private.feature_allowed(pr.id, 'branding')
            ) AS customization
          ) b
        ),
        'senderName', (
          SELECT n.sender_name
          FROM public.app_settings s, LATERAL (SELECT s.settings #>> '{mail,senderName}' AS sender_name) n
          WHERE
            s.project_id = pr.id
            AND jsonb_typeof(s.settings #> '{mail,senderName}') = 'string'
            AND char_length(n.sender_name) BETWEEN 1 AND 64
            AND n.sender_name !~ '[\x01-\x1f\x7f-\x9f<>"\\]'
            AND n.sender_name !~ '^[ \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]*$'
        ),
        'adminContact', public.project_admin_contact(p_project_id)
      )
    FROM public.projects pr
    WHERE pr.id = p_project_id
  );
END;
$$;
