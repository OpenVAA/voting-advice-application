-- Retention of the audit log and of mailings, and a project's own deletion date
--
-- WHAT IT ADDS. Two periods in private.retention_settings, `audit_log_days` and `mailing_days`, both unset; private.retention_close_projects, which from the date a project states at `privacy.deleteContestantDataOn` of its settings removes the project's invitations, feedback, mailings, the entity-scope grants on its entities and the sign-in accounts left with no grant. private.retention_run applies all three.
--
-- WHAT IT CHANGES. private.stored_settings_schema takes the member `privacy`, at the top level and in a test variant, so that the publisher's privacy details and the deletion date can be stored.
--
-- WHAT IT LEAVES. Every stored row until a deployment sets a period or a project states a date. Entities and their answers are never removed by it.
--------------------------------------------------------------------------------
ALTER TABLE private.retention_settings
ADD COLUMN IF NOT EXISTS audit_log_days integer CHECK (audit_log_days > 0),
ADD COLUMN IF NOT EXISTS mailing_days integer CHECK (mailing_days > 0);

CREATE OR REPLACE FUNCTION private.retention_close_projects () RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_projects uuid[];
  v_users uuid[];
  v_invitations integer;
  v_feedback integer;
  v_mailings integer;
  v_grants integer;
  v_accounts integer;
BEGIN
  SELECT COALESCE(array_agg(a.project_id), '{}') INTO v_projects
  FROM public.app_settings a
  WHERE a.settings #>> '{privacy,deleteContestantDataOn}' ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$'
    AND a.settings #>> '{privacy,deleteContestantDataOn}' <= to_char(current_date, 'YYYY-MM-DD');

  DELETE FROM public.invitations i WHERE i.project_id = ANY (v_projects);
  GET DIAGNOSTICS v_invitations = ROW_COUNT;

  DELETE FROM public.feedback f WHERE f.project_id = ANY (v_projects);
  GET DIAGNOSTICS v_feedback = ROW_COUNT;

  DELETE FROM private.mailings m WHERE m.project_id = ANY (v_projects);
  GET DIAGNOSTICS v_mailings = ROW_COUNT;

  WITH
    entities AS (
      SELECT 'candidate'::public.entity_type AS type, e.id FROM public.candidates e WHERE e.project_id = ANY (v_projects)
      UNION ALL
      SELECT 'organization', e.id FROM public.organizations e WHERE e.project_id = ANY (v_projects)
      UNION ALL
      SELECT 'faction', e.id FROM public.factions e WHERE e.project_id = ANY (v_projects)
      UNION ALL
      SELECT 'alliance', e.id FROM public.alliances e WHERE e.project_id = ANY (v_projects)
    ),
    removed AS (
      DELETE FROM public.grants g
      USING entities e
      WHERE g.scope = 'entity' AND g.target_type = e.type AND g.target_id = e.id
      RETURNING g.user_id
    )
  SELECT COALESCE(array_agg(DISTINCT r.user_id), '{}'), count(*) INTO v_users, v_grants FROM removed r;

  DELETE FROM auth.users u
  WHERE u.id = ANY (v_users)
    AND NOT EXISTS (SELECT 1 FROM public.grants g WHERE g.user_id = u.id);
  GET DIAGNOSTICS v_accounts = ROW_COUNT;

  RETURN jsonb_build_object(
    'invitations', v_invitations,
    'feedback', v_feedback,
    'mailings', v_mailings,
    'grants', v_grants,
    'accounts', v_accounts
  );
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.retention_close_projects ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE OR REPLACE FUNCTION private.retention_run () RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_set private.retention_settings;
  v_tickets integer;
  v_throttle integer;
  v_slots integer;
  v_feedback integer := 0;
  v_invitations integer := 0;
  v_accounts integer := 0;
  v_audit integer := 0;
  v_mailings integer := 0;
  v_closed jsonb;
BEGIN
  SELECT * INTO v_set FROM private.retention_settings;

  v_closed := private.retention_close_projects();

  v_tickets := private.purge_support_tickets();

  DELETE FROM private.access_throttle t
  WHERE t.window_start < now() - interval '2 days';
  GET DIAGNOSTICS v_throttle = ROW_COUNT;

  DELETE FROM private.upload_slots s
  WHERE s.expires_at < now() - interval '1 day'
    AND NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.name = s.path);
  GET DIAGNOSTICS v_slots = ROW_COUNT;

  IF v_set.feedback_days IS NOT NULL THEN
    DELETE FROM public.feedback f
    WHERE f.created_at < now() - make_interval(days => v_set.feedback_days);
    GET DIAGNOSTICS v_feedback = ROW_COUNT;
  END IF;

  IF v_set.invitation_days IS NOT NULL THEN
    DELETE FROM public.invitations i
    WHERE COALESCE(i.claimed_at, i.expires_at) < now() - make_interval(days => v_set.invitation_days);
    GET DIAGNOSTICS v_invitations = ROW_COUNT;
  END IF;

  IF v_set.unused_account_days IS NOT NULL THEN
    DELETE FROM auth.users u
    WHERE COALESCE(u.last_sign_in_at, u.created_at) < now() - make_interval(days => v_set.unused_account_days)
      AND NOT EXISTS (SELECT 1 FROM public.grants g WHERE g.user_id = u.id)
      AND NOT EXISTS (
        SELECT 1
        FROM public.invitations i
        WHERE i.claimed_at IS NULL
          AND (i.expires_at IS NULL OR i.expires_at > now())
          AND lower(u.email) IN (i.email, i.pending_email)
      )
      AND NOT EXISTS (SELECT 1 FROM private.account_invitations i WHERE i.email = lower(u.email));
    GET DIAGNOSTICS v_accounts = ROW_COUNT;
  END IF;

  IF v_set.audit_log_days IS NOT NULL THEN
    DELETE FROM public.admin_audit_log l
    WHERE l.created_at < now() - make_interval(days => v_set.audit_log_days);
    GET DIAGNOSTICS v_audit = ROW_COUNT;
  END IF;

  IF v_set.mailing_days IS NOT NULL THEN
    DELETE FROM private.mailings m
    WHERE m.status IN ('sent', 'stopped')
      AND COALESCE(m.finished_at, m.updated_at) < now() - make_interval(days => v_set.mailing_days);
    GET DIAGNOSTICS v_mailings = ROW_COUNT;
  END IF;

  RETURN jsonb_build_object(
    'support_tickets', v_tickets,
    'throttle_rows', v_throttle,
    'upload_slots', v_slots,
    'feedback', v_feedback,
    'invitations', v_invitations,
    'accounts', v_accounts,
    'audit_rows', v_audit,
    'mailings', v_mailings,
    'closed_projects', v_closed
  );
END;
$$;

-- stored_settings_schema: `StoredSettingsSchema`
CREATE OR REPLACE FUNCTION private.stored_settings_schema () RETURNS json LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $schema$
SELECT $json${
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "survey": {"type":"object","properties":{"linkTemplate":{"type":"string","minLength":1},"showIn":{"type":"array","items":{"type":"string","enum":["frontpage","entityDetails","navigation","resultsPopup"]}}},"required":["linkTemplate"],"additionalProperties":false},
    "entityDetails": {"type":"object","properties":{"contents":{"type":"object","properties":{"candidate":{"type":"array","items":{"type":"string"}},"organization":{"type":"array","items":{"type":"string"}},"alliance":{"type":"array","items":{"type":"string"}}},"additionalProperties":false},"showMissingElectionSymbol":{"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"type":"boolean"}},"showMissingAnswers":{"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"type":"boolean"}}},"additionalProperties":false},
    "header": {"type":"object","properties":{"showFeedback":{"type":"boolean"},"showHelp":{"type":"boolean"},"showShare":{"type":"boolean"},"background":{"type":"string","enum":["base-100","base-200","base-300"]}},"additionalProperties":false},
    "footer": {"type":"object","properties":{"showCredit":{"type":"boolean"}},"additionalProperties":false},
    "video": {"type":"object","properties":{"waitingLoop":{"type":"boolean"},"startMode":{"type":"string","enum":["autoplay","click"]}},"additionalProperties":false},
    "frontPage": {"type":"object","properties":{"showSteps":{"type":"boolean"},"skipIntro":{"type":"boolean"}},"additionalProperties":false},
    "answerSaving": {"type":"object","properties":{"prompt":{"type":"string","enum":["beforeQuestions","popup","never"]},"saveByDefault":{"type":"boolean"},"expireFrom":{"type":"string","enum":["lastElection","lastChange"]},"expireAfterDays":{"type":"integer","minimum":0,"maximum":9007199254740991}},"additionalProperties":false},
    "about": {"type":"object","properties":{"showOrganizationMatching":{"type":"boolean"},"showSource":{"type":"boolean"}},"additionalProperties":false},
    "info": {"type":"object","properties":{"showElectionDate":{"type":"boolean"}},"additionalProperties":false},
    "intro": {"type":"object","properties":{"showSteps":{"type":"boolean"}},"additionalProperties":false},
    "entities": {"type":"object","properties":{"hideIfMissingAnswers":{"type":"object","properties":{"candidate":{"type":"boolean"},"organization":{"type":"boolean"}},"additionalProperties":false},"showAllNominations":{"type":"boolean"}},"additionalProperties":false},
    "matching": {"type":"object","properties":{"minimumAnswers":{"type":"number"},"organizationMatching":{"type":"string","enum":["none","answersOnly","impute"]},"questionWeights":{"$ref":"#/$defs/__schema0"},"distanceMetric":{"type":"string","enum":["manhattan","euclidean"]}},"additionalProperties":false},
    "questions": {"type":"object","properties":{"categoryIntros":{"type":"object","properties":{"allowSkip":{"type":"boolean"},"show":{"type":"boolean"}},"additionalProperties":false},"interactiveInfo":{"type":"object","properties":{"enabled":{"type":"boolean"}},"additionalProperties":false},"questionsIntro":{"type":"object","properties":{"allowCategorySelection":{"type":"boolean"},"show":{"type":"boolean"}},"additionalProperties":false},"showCategoryTags":{"type":"boolean"},"showResultsLink":{"type":"boolean"},"autoAdvance":{"type":"boolean"},"resultsPreview":{"type":"object","properties":{"enabled":{"type":"boolean"},"entityType":{"type":"string","enum":["candidate","organization"]},"numResults":{"type":"integer","minimum":1,"maximum":9007199254740991},"minimumAnswers":{"type":"integer","minimum":0,"maximum":9007199254740991},"electionId":{"type":"string"},"contents":{"type":"array","items":{"type":"string"}},"initiallyOpen":{"type":"boolean"}},"additionalProperties":false},"showQuestionNumber":{"type":"boolean"},"showArgumentsInBasicInfo":{"type":"boolean"}},"additionalProperties":false},
    "results": {"type":"object","properties":{"cardContents":{"type":"object","properties":{"candidate":{"type":"array","items":{"$ref":"#/$defs/__schema3"}},"organization":{"type":"array","items":{"$ref":"#/$defs/__schema3"}},"alliance":{"type":"array","items":{"$ref":"#/$defs/__schema3"}}},"additionalProperties":false},"sections":{"minItems":1,"type":"array","items":{"$ref":"#/$defs/__schema4"}},"showFeedbackPopup":{"type":"number"},"showSurveyPopup":{"type":"number"}},"additionalProperties":false},
    "elections": {"type":"object","properties":{"disallowSelection":{"type":"boolean"},"showElectionTags":{"type":"boolean"},"startFromConstituencyGroup":{"type":"string"},"fewNominationsWarning":{"type":"object","properties":{"thresholds":{"type":"object","propertyNames":{"type":"string","enum":["candidate","organization"]},"additionalProperties":{"type":"integer","minimum":1,"maximum":9007199254740991}},"showIn":{"type":"array","items":{"type":"string","enum":["results","picker"]}}},"additionalProperties":false}},"additionalProperties":false},
    "access": {"type":"object","properties":{"contestantApp":{"type":"boolean"},"underMaintenance":{"type":"boolean"},"contestantEditing":{"type":"string","enum":["open","nominationsLocked","locked"]}},"additionalProperties":false},
    "notifications": {"type":"object","properties":{"contestantApp":{"anyOf":[{"$ref":"#/$defs/__schema5"},{"type":"null"}]},"voterApp":{"anyOf":[{"$ref":"#/$defs/__schema5"},{"type":"null"}]}},"additionalProperties":false},
    "contestantApp": {"type":"object","properties":{"questions":{"type":"object","properties":{"hideVideo":{"type":"boolean"},"hideHero":{"type":"boolean"}},"additionalProperties":false},"nominations":{"type":"object","properties":{"hideElectionSymbol":{"type":"boolean"}},"additionalProperties":false},"servedEntityTypes":{"$ref":"#/$defs/__schema6"}},"additionalProperties":false},
    "analytics": {"type":"object","properties":{"trackEvents":{"type":"boolean"},"enabled":{"type":"boolean"},"consentMode":{"type":"string","enum":["gated","free"]},"visitIdMode":{"type":"string","enum":["memory","none"]}},"additionalProperties":false},
    "mail": {"type":"object","properties":{"senderName":{"$ref":"#/$defs/__schema10"}},"additionalProperties":false},
    "admin": {"type":"object","properties":{"email":{"type":"string","format":"email","pattern":"^(?:[A-Za-z0-9_'+\\-]+\\.)*[A-Za-z0-9_'+\\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\\-]*\\.)+[A-Za-z]{2,}$"}},"additionalProperties":false},
    "privacy": {"type":"object","properties":{"controllerName":{"type":"string","maxLength":200},"contactEmail":{"type":"string","format":"email","pattern":"^(?:[A-Za-z0-9_'+\\-]+\\.)*[A-Za-z0-9_'+\\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\\-]*\\.)+[A-Za-z]{2,}$"},"dataProtectionOfficer":{"type":"string","maxLength":200},"supervisoryAuthority":{"type":"string","maxLength":200},"supervisoryAuthorityUrl":{"type":"string","maxLength":2000,"format":"uri"},"processors":{"$ref":"#/$defs/__schema2"},"aiProcessing":{"type":"boolean"},"deleteContestantDataOn":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"}},"additionalProperties":false},
    "ext": {"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"$ref":"#/$defs/__schema11"}},
    "testConditions": {"type":"object","propertyNames":{"type":"string","pattern":"^[A-Za-z0-9_-]{1,64}$"},"additionalProperties":{"type":"object","properties":{"survey":{"type":"object","properties":{"linkTemplate":{"type":"string","minLength":1},"showIn":{"type":"array","items":{"type":"string","enum":["frontpage","entityDetails","navigation","resultsPopup"]}}},"required":["linkTemplate"],"additionalProperties":false},"entityDetails":{"type":"object","properties":{"contents":{"type":"object","properties":{"candidate":{"type":"array","items":{"type":"string"}},"organization":{"type":"array","items":{"type":"string"}},"alliance":{"type":"array","items":{"type":"string"}}},"additionalProperties":false},"showMissingElectionSymbol":{"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"type":"boolean"}},"showMissingAnswers":{"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"type":"boolean"}}},"additionalProperties":false},"header":{"type":"object","properties":{"showFeedback":{"type":"boolean"},"showHelp":{"type":"boolean"},"showShare":{"type":"boolean"},"background":{"type":"string","enum":["base-100","base-200","base-300"]}},"additionalProperties":false},"footer":{"type":"object","properties":{"showCredit":{"type":"boolean"}},"additionalProperties":false},"video":{"type":"object","properties":{"waitingLoop":{"type":"boolean"},"startMode":{"type":"string","enum":["autoplay","click"]}},"additionalProperties":false},"frontPage":{"type":"object","properties":{"showSteps":{"type":"boolean"},"skipIntro":{"type":"boolean"}},"additionalProperties":false},"answerSaving":{"type":"object","properties":{"prompt":{"type":"string","enum":["beforeQuestions","popup","never"]},"saveByDefault":{"type":"boolean"},"expireFrom":{"type":"string","enum":["lastElection","lastChange"]},"expireAfterDays":{"type":"integer","minimum":0,"maximum":9007199254740991}},"additionalProperties":false},"about":{"type":"object","properties":{"showOrganizationMatching":{"type":"boolean"},"showSource":{"type":"boolean"}},"additionalProperties":false},"info":{"type":"object","properties":{"showElectionDate":{"type":"boolean"}},"additionalProperties":false},"intro":{"type":"object","properties":{"showSteps":{"type":"boolean"}},"additionalProperties":false},"entities":{"type":"object","properties":{"hideIfMissingAnswers":{"type":"object","properties":{"candidate":{"type":"boolean"},"organization":{"type":"boolean"}},"additionalProperties":false},"showAllNominations":{"type":"boolean"}},"additionalProperties":false},"matching":{"type":"object","properties":{"minimumAnswers":{"type":"number"},"organizationMatching":{"type":"string","enum":["none","answersOnly","impute"]},"questionWeights":{"$ref":"#/$defs/__schema0"},"distanceMetric":{"type":"string","enum":["manhattan","euclidean"]}},"additionalProperties":false},"questions":{"type":"object","properties":{"categoryIntros":{"type":"object","properties":{"allowSkip":{"type":"boolean"},"show":{"type":"boolean"}},"additionalProperties":false},"interactiveInfo":{"type":"object","properties":{"enabled":{"type":"boolean"}},"additionalProperties":false},"questionsIntro":{"type":"object","properties":{"allowCategorySelection":{"type":"boolean"},"show":{"type":"boolean"}},"additionalProperties":false},"showCategoryTags":{"type":"boolean"},"showResultsLink":{"type":"boolean"},"autoAdvance":{"type":"boolean"},"resultsPreview":{"type":"object","properties":{"enabled":{"type":"boolean"},"entityType":{"type":"string","enum":["candidate","organization"]},"numResults":{"type":"integer","minimum":1,"maximum":9007199254740991},"minimumAnswers":{"type":"integer","minimum":0,"maximum":9007199254740991},"electionId":{"type":"string"},"contents":{"type":"array","items":{"type":"string"}},"initiallyOpen":{"type":"boolean"}},"additionalProperties":false},"showQuestionNumber":{"type":"boolean"},"showArgumentsInBasicInfo":{"type":"boolean"}},"additionalProperties":false},"results":{"type":"object","properties":{"cardContents":{"type":"object","properties":{"candidate":{"type":"array","items":{"$ref":"#/$defs/__schema3"}},"organization":{"type":"array","items":{"$ref":"#/$defs/__schema3"}},"alliance":{"type":"array","items":{"$ref":"#/$defs/__schema3"}}},"additionalProperties":false},"sections":{"minItems":1,"type":"array","items":{"$ref":"#/$defs/__schema12"}},"showFeedbackPopup":{"type":"number"},"showSurveyPopup":{"type":"number"}},"additionalProperties":false},"elections":{"type":"object","properties":{"disallowSelection":{"type":"boolean"},"showElectionTags":{"type":"boolean"},"startFromConstituencyGroup":{"type":"string"},"fewNominationsWarning":{"type":"object","properties":{"thresholds":{"type":"object","propertyNames":{"type":"string","enum":["candidate","organization"]},"additionalProperties":{"type":"integer","minimum":1,"maximum":9007199254740991}},"showIn":{"type":"array","items":{"type":"string","enum":["results","picker"]}}},"additionalProperties":false}},"additionalProperties":false},"access":{"type":"object","properties":{"contestantApp":{"type":"boolean"},"underMaintenance":{"type":"boolean"},"contestantEditing":{"type":"string","enum":["open","nominationsLocked","locked"]}},"additionalProperties":false},"notifications":{"type":"object","properties":{"contestantApp":{"anyOf":[{"$ref":"#/$defs/__schema5"},{"type":"null"}]},"voterApp":{"anyOf":[{"$ref":"#/$defs/__schema5"},{"type":"null"}]}},"additionalProperties":false},"contestantApp":{"type":"object","properties":{"questions":{"type":"object","properties":{"hideVideo":{"type":"boolean"},"hideHero":{"type":"boolean"}},"additionalProperties":false},"nominations":{"type":"object","properties":{"hideElectionSymbol":{"type":"boolean"}},"additionalProperties":false},"servedEntityTypes":{"$ref":"#/$defs/__schema6"}},"additionalProperties":false},"analytics":{"type":"object","properties":{"trackEvents":{"type":"boolean"},"enabled":{"type":"boolean"},"consentMode":{"type":"string","enum":["gated","free"]},"visitIdMode":{"type":"string","enum":["memory","none"]}},"additionalProperties":false},"mail":{"type":"object","properties":{"senderName":{"$ref":"#/$defs/__schema10"}},"additionalProperties":false},"admin":{"type":"object","properties":{"email":{"type":"string","format":"email","pattern":"^(?:[A-Za-z0-9_'+\\-]+\\.)*[A-Za-z0-9_'+\\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\\-]*\\.)+[A-Za-z]{2,}$"}},"additionalProperties":false},"privacy":{"type":"object","properties":{"controllerName":{"type":"string","maxLength":200},"contactEmail":{"type":"string","format":"email","pattern":"^(?:[A-Za-z0-9_'+\\-]+\\.)*[A-Za-z0-9_'+\\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\\-]*\\.)+[A-Za-z]{2,}$"},"dataProtectionOfficer":{"type":"string","maxLength":200},"supervisoryAuthority":{"type":"string","maxLength":200},"supervisoryAuthorityUrl":{"type":"string","maxLength":2000,"format":"uri"},"processors":{"$ref":"#/$defs/__schema2"},"aiProcessing":{"type":"boolean"},"deleteContestantDataOn":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"}},"additionalProperties":false},"ext":{"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"$ref":"#/$defs/__schema13"}}},"additionalProperties":false}}
  },
  "$defs": {
    "__schema0": {"anyOf":[{"type":"string","const":"none"},{"type":"string","enum":["half-normal-double","normal-double"]},{"minItems":2,"type":"array","items":{"$ref":"#/$defs/__schema1"}}]},
    "__schema1": {"type":"object","properties":{"weight":{"type":"number","exclusiveMinimum":0},"label":{"$ref":"#/$defs/__schema2"}},"required":["weight"],"additionalProperties":false},
    "__schema2": {"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"type":"string"}},
    "__schema3": {"anyOf":[{"type":"string"},{"type":"object","properties":{"question":{"type":"string"},"hideLabel":{"type":"boolean"},"format":{"type":"string"}},"required":["question"],"additionalProperties":false}]},
    "__schema4": {"type":"string","enum":["candidate","organization","alliance"]},
    "__schema5": {"type":"object","properties":{"show":{"type":"boolean"},"title":{"$ref":"#/$defs/__schema2"},"content":{"$ref":"#/$defs/__schema2"},"icon":{"type":"string"}},"additionalProperties":false},
    "__schema6": {"type":"object","properties":{"candidate":{"$ref":"#/$defs/__schema7"},"organization":{"$ref":"#/$defs/__schema9"}},"additionalProperties":false,"minProperties":1},
    "__schema7": {"$ref":"#/$defs/__schema8"},
    "__schema8": {"type":"object","properties":{"registrationModes":{"type":"array","items":{"type":"string","enum":["identity_provider","email","code"]}}},"required":["registrationModes"],"additionalProperties":false},
    "__schema9": {"$ref":"#/$defs/__schema8"},
    "__schema10": {"type":"string","minLength":1,"maxLength":64,"pattern":"^(?=\\s*\\S)[^\\p{Cc}<>\"\\\\]+$"},
    "__schema11": {"anyOf":[{"type":"string"},{"type":"number"},{"type":"boolean"},{"type":"null"},{"type":"array","items":{"$ref":"#/$defs/__schema11"}},{"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"$ref":"#/$defs/__schema11"}}]},
    "__schema12": {"type":"string","enum":["candidate","organization","alliance"]},
    "__schema13": {"anyOf":[{"type":"string"},{"type":"number"},{"type":"boolean"},{"type":"null"},{"type":"array","items":{"$ref":"#/$defs/__schema13"}},{"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"$ref":"#/$defs/__schema13"}}]}
  }
}$json$::json;
$schema$;
