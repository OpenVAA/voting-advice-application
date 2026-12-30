-- Drop public.merge_question_custom_data_locale
--
-- WHAT IT CHANGES. The function is dropped: nothing calls it. Texts a language model wrote reach a question's `custom_data` through public.resolve_question_ai_drafts, and an administrator's own edits through the question update.
--
-- WHAT IT LEAVES. Every stored row, and every other writer of questions.
--------------------------------------------------------------------------------
DROP FUNCTION public.merge_question_custom_data_locale (uuid, text, jsonb, timestamptz);
