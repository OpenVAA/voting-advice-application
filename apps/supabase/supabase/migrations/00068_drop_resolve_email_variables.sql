--------------------------------------------------------------------------------
-- No mail reads its recipients from resolve_email_variables
--
-- WHAT IT REMOVES. public.resolve_email_variables, which only the retired send-email Edge Function called. A mail to many contestants is a mailing: public.admin_mailing_audience and public.mailing_claim answer its recipients, their languages and their variables.
--
-- WHAT IT LEAVES. private.localized_in_locales, which private.mailing_variables calls, and public.account_access_mail_settings.
--------------------------------------------------------------------------------
DROP FUNCTION public.resolve_email_variables (uuid, uuid[], text, text);
