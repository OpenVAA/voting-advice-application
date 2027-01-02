--------------------------------------------------------------------------------
-- Contestants' second factor: a project chooses whether its contestants give a second factor at sign-in
--
-- WHAT IT ADDS. The deployment setting `contestant_second_factor`, the least a project may ask; private.contestant_second_factor, which answers the stricter of it and the project's app setting `access.contestantSecondFactor`; private.contestant_second_factor_owed; and private.caller_gave_second_factor, which states once what private.second_factor_owed read inline.
--
-- WHAT IT CHANGES. The stored settings' shape admits `access.contestantSecondFactor`. user_can counts no entity grant of a caller whose session owes the second factor the grant's project asks of contestants, and private.caller_entity_ids names none of the caller's entities there. get_caller_second_factor takes an optional project and then also answers `contestant`.
--
-- WHAT IT LEAVES. Every project and the deployment start at `off`, under which nothing is asked. The rule for administrators, and what a global, account or project grant gives, are as they were.
--------------------------------------------------------------------------------
ALTER TABLE private.deployment_settings
ADD COLUMN contestant_second_factor text NOT NULL DEFAULT 'off' CONSTRAINT deployment_settings_contestant_second_factor_check CHECK (
  contestant_second_factor IN ('off', 'optional', 'required')
);

CREATE OR REPLACE FUNCTION private.caller_gave_second_factor () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN private.current_program() IS NULL THEN private.session_gave_second_factor()
    ELSE EXISTS (
      SELECT 1 FROM private.program_access a
      WHERE a.user_id = (SELECT auth.uid()) AND a.client_id = private.current_program() AND a.allowed_with_second_factor
    )
  END;
$$;

CREATE OR REPLACE FUNCTION private.second_factor_owed () RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL
    AND NOT private.caller_gave_second_factor()
    AND private.second_factor_required();
$$;

CREATE OR REPLACE FUNCTION private.contestant_second_factor (p_project_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT (ARRAY['off', 'optional', 'required'])[
    GREATEST(
      array_position(ARRAY['off', 'optional', 'required'], (SELECT d.contestant_second_factor FROM private.deployment_settings d)),
      array_position(
        ARRAY['off', 'optional', 'required'],
        (SELECT s.settings #>> '{access,contestantSecondFactor}' FROM public.app_settings s WHERE s.project_id = p_project_id)
      ),
      1
    )
  ];
$$;

CREATE OR REPLACE FUNCTION private.contestant_second_factor_owed (p_project_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT CASE
    WHEN (SELECT auth.uid()) IS NULL OR private.caller_gave_second_factor() THEN false
    ELSE
      CASE private.contestant_second_factor(p_project_id)
        WHEN 'required' THEN true
        WHEN 'optional' THEN EXISTS (
          SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = (SELECT auth.uid()) AND f.status = 'verified'
        )
        ELSE false
      END
  END;
$$;

GRANT
EXECUTE ON FUNCTION private.caller_gave_second_factor (),
private.contestant_second_factor (uuid),
private.contestant_second_factor_owed (uuid) TO anon,
authenticated,
service_role;

DROP FUNCTION public.get_caller_second_factor ();

CREATE OR REPLACE FUNCTION public.get_caller_second_factor (p_project_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT jsonb_build_object(
    'enrolled', EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = (SELECT auth.uid()) AND f.status = 'verified'),
    'owed', private.second_factor_owed(),
    'required', private.deployment_requires_second_factor()
  ) || CASE
    WHEN p_project_id IS NULL THEN '{}'::jsonb
    ELSE jsonb_build_object(
      'contestant', jsonb_build_object(
        'mode', private.contestant_second_factor(p_project_id),
        'owed', private.contestant_second_factor_owed(p_project_id)
      )
    )
  END;
$$;

REVOKE
EXECUTE ON FUNCTION public.get_caller_second_factor (uuid)
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.get_caller_second_factor (uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.user_can (
  p_scope public.grant_scope_type,
  p_target_id uuid,
  p_permission public.grant_permission,
  p_target_type public.entity_type DEFAULT NULL
) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  g record;
  g_permissions public.grant_permission[];
  v_project_id uuid;
  v_account_id uuid;
  v_second_factor_owed boolean := private.second_factor_owed();
BEGIN
  IF p_scope IS NULL OR p_permission IS NULL THEN RETURN false; END IF;

  -- A NULL target is meaningful only at global scope, where there is no object to name. At every other scope it is a degenerate input and denies.
  IF p_target_id IS NULL AND p_scope <> 'global' THEN RETURN false; END IF;

  -- An entity is named by its type and id together, so an entity-scope question without a type denies.
  IF p_scope = 'entity' AND p_target_type IS NULL THEN RETURN false; END IF;

  IF private.current_program() IS NOT NULL THEN
    IF p_scope NOT IN ('project', 'entity') THEN RETURN false; END IF;
    IF p_scope = 'project' THEN
      v_project_id := p_target_id;
    ELSE
      v_project_id := private.entity_project_id(p_target_type, p_target_id);
    END IF;
    IF NOT private.within_program_reach(v_project_id) THEN RETURN false; END IF;
  END IF;

  -- The caller's own rows. A NULL caller id matches no row, so the loop does not run and the answer is false.
  FOR g IN
    SELECT gr.scope, gr.role, gr.target_type, gr.target_id
    FROM public.grants gr
    WHERE gr.user_id = (SELECT auth.uid())
  LOOP
    -- An administrative grant does not count in a session that owes a second factor.
    CONTINUE WHEN v_second_factor_owed AND g.scope <> 'entity';

    -- Half 1: the verb. This is the only place user_can consults the matrix.
    g_permissions := public.grant_role_permissions(g.scope, g.role, g.target_type);
    CONTINUE WHEN g_permissions IS NULL OR NOT (p_permission = ANY (g_permissions));

    -- An entity grant does not count in a session that owes the second factor its project asks of contestants.
    CONTINUE WHEN g.scope = 'entity'
      AND private.contestant_second_factor_owed(private.entity_project_id(g.target_type, g.target_id));

    -- Half 2: reach. Downward-or-equal from the grant's own target, plus the two named branches below. Every hop denies when it finds no row; no branch treats a NULL comparison result as a match.
    IF g.scope = 'global' THEN
      -- Reaches everything that exists. The existence check is deliberate: an entity that resolves to no project is not an object any grant reaches, and a global grant must not be the one branch that says otherwise because its lookup was skipped.
      CONTINUE WHEN p_scope = 'entity' AND private.entity_project_id(p_target_type, p_target_id) IS NULL;
      RETURN true;
    END IF;

    -- A project-scope question asked of an account or a project grant: the reach rule private.grant_reaches_project states once.
    IF p_scope = 'project' AND g.scope IN ('account', 'project')
       AND private.grant_reaches_project(g.scope, g.target_type, g.target_id, p_target_id) THEN
      RETURN true;
    END IF;

    IF g.scope = 'account' THEN
      IF p_scope = 'account' AND p_target_id = g.target_id THEN RETURN true; END IF;
      IF p_scope = 'entity' THEN
        v_project_id := private.entity_project_id(p_target_type, p_target_id);
        IF v_project_id IS NOT NULL THEN
          SELECT account_id INTO v_account_id FROM public.projects WHERE id = v_project_id;
          IF v_account_id IS NOT NULL AND v_account_id = g.target_id THEN RETURN true; END IF;
        END IF;
      END IF;
      CONTINUE;
    END IF;

    IF g.scope = 'project' THEN
      IF p_scope = 'entity' THEN
        v_project_id := private.entity_project_id(p_target_type, p_target_id);
        IF v_project_id IS NOT NULL AND v_project_id = g.target_id THEN RETURN true; END IF;
      END IF;
      CONTINUE;
    END IF;

    -- g.scope = 'entity'. Reach is equality with the granted entity, type and id both, which is what an `own` matrix cell means, plus the named branches below.
    IF p_scope = 'entity' AND g.target_type = p_target_type AND p_target_id = g.target_id THEN RETURN true; END IF;

    -- NAMED BRANCH 1, the project-read branch: an entity grantee may read the structure of its entity's project. The permission is a literal so the hop cannot widen to another verb; a general upward-reach rule would also answer yes to entity.edit_answers at account scope.
    IF p_scope = 'project' AND p_permission = 'project.read_structure' THEN
      v_project_id := private.entity_project_id(g.target_type, g.target_id);
      IF v_project_id IS NOT NULL AND v_project_id = p_target_id THEN RETURN true; END IF;
    END IF;

    -- NAMED BRANCH 2, the child-nominee branch: an entity grantee may read the nominations of an entity nominated under one of its own entity's nominations, but not that entity's answers. Like branch 1, the permission is a literal so the hop cannot widen to another verb.
    IF p_scope = 'entity' AND p_permission = 'nomination.read'
       AND private.is_child_nominee(g.target_type, g.target_id, p_target_type, p_target_id) THEN
      RETURN true;
    END IF;

    CONTINUE;
  END LOOP;

  RETURN false;
END;
$$;

CREATE OR REPLACE FUNCTION private.caller_entity_ids (
  p_project_id uuid,
  p_entity_type public.entity_type
) RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER
SET
  search_path = '' AS $$
  SELECT g.target_id
  FROM public.grants g
  WHERE g.user_id = (SELECT auth.uid())
    AND g.scope = 'entity'
    AND g.role = 'editor'
    AND g.target_type = p_entity_type
    AND private.within_program_reach(p_project_id)
    AND NOT private.contestant_second_factor_owed(p_project_id)
    AND CASE p_entity_type
      WHEN 'candidate' THEN EXISTS (SELECT 1 FROM public.candidates e WHERE e.id = g.target_id AND e.project_id = p_project_id)
      WHEN 'organization' THEN EXISTS (SELECT 1 FROM public.organizations e WHERE e.id = g.target_id AND e.project_id = p_project_id)
      WHEN 'faction' THEN EXISTS (SELECT 1 FROM public.factions e WHERE e.id = g.target_id AND e.project_id = p_project_id)
      WHEN 'alliance' THEN EXISTS (SELECT 1 FROM public.alliances e WHERE e.id = g.target_id AND e.project_id = p_project_id)
    END;
$$;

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
    "answerEditing": {"type":"object","properties":{"inResults":{"type":"boolean"},"showResultsPreview":{"type":"boolean"},"inEntityDetails":{"type":"boolean"},"inComparison":{"type":"boolean"}},"additionalProperties":false},
    "bookmarks": {"type":"object","properties":{"enabled":{"type":"boolean"},"comparison":{"type":"boolean"}},"additionalProperties":false},
    "about": {"type":"object","properties":{"showOrganizationMatching":{"type":"boolean"},"showSource":{"type":"boolean"}},"additionalProperties":false},
    "info": {"type":"object","properties":{"showElectionDate":{"type":"boolean"}},"additionalProperties":false},
    "intro": {"type":"object","properties":{"showSteps":{"type":"boolean"}},"additionalProperties":false},
    "entities": {"type":"object","properties":{"hideIfMissingAnswers":{"type":"object","properties":{"candidate":{"type":"boolean"},"organization":{"type":"boolean"}},"additionalProperties":false},"showAllNominations":{"type":"boolean"}},"additionalProperties":false},
    "matching": {"type":"object","properties":{"minimumAnswers":{"type":"number"},"organizationMatching":{"type":"string","enum":["none","answersOnly","impute"]},"questionWeights":{"$ref":"#/$defs/__schema0"},"distanceMetric":{"type":"string","enum":["manhattan","euclidean"]}},"additionalProperties":false},
    "questions": {"type":"object","properties":{"allowPinning":{"type":"boolean"},"categoryIntros":{"type":"object","properties":{"allowSkip":{"type":"boolean"},"show":{"type":"boolean"}},"additionalProperties":false},"interactiveInfo":{"type":"object","properties":{"enabled":{"type":"boolean"}},"additionalProperties":false},"questionsIntro":{"type":"object","properties":{"allowCategorySelection":{"type":"boolean"},"show":{"type":"boolean"}},"additionalProperties":false},"showCategoryTags":{"type":"boolean"},"showResultsLink":{"type":"boolean"},"autoAdvance":{"type":"boolean"},"resultsPreview":{"type":"object","properties":{"enabled":{"type":"boolean"},"entityType":{"type":"string","enum":["candidate","organization"]},"numResults":{"type":"integer","minimum":1,"maximum":9007199254740991},"minimumAnswers":{"type":"integer","minimum":0,"maximum":9007199254740991},"electionId":{"type":"string"},"contents":{"type":"array","items":{"type":"string"}},"initiallyOpen":{"type":"boolean"}},"additionalProperties":false},"showQuestionNumber":{"type":"boolean"},"showArgumentsInBasicInfo":{"type":"boolean"}},"additionalProperties":false},
    "results": {"type":"object","properties":{"cardContents":{"type":"object","properties":{"candidate":{"type":"array","items":{"$ref":"#/$defs/__schema3"}},"organization":{"type":"array","items":{"$ref":"#/$defs/__schema3"}},"alliance":{"type":"array","items":{"$ref":"#/$defs/__schema3"}}},"additionalProperties":false},"sections":{"minItems":1,"type":"array","items":{"$ref":"#/$defs/__schema4"}},"showFeedbackPopup":{"type":"number"},"showSurveyPopup":{"type":"number"}},"additionalProperties":false},
    "elections": {"type":"object","properties":{"disallowSelection":{"type":"boolean"},"showElectionTags":{"type":"boolean"},"startFromConstituencyGroup":{"type":"string"},"fewNominationsWarning":{"type":"object","properties":{"thresholds":{"type":"object","propertyNames":{"type":"string","enum":["candidate","organization"]},"additionalProperties":{"type":"integer","minimum":1,"maximum":9007199254740991}},"showIn":{"type":"array","items":{"type":"string","enum":["results","picker"]}}},"additionalProperties":false}},"additionalProperties":false},
    "access": {"type":"object","properties":{"contestantApp":{"type":"boolean"},"underMaintenance":{"type":"boolean"},"contestantEditing":{"type":"string","enum":["open","nominationsLocked","locked"]},"contestantSecondFactor":{"type":"string","enum":["off","optional","required"]}},"additionalProperties":false},
    "notifications": {"type":"object","properties":{"contestantApp":{"anyOf":[{"$ref":"#/$defs/__schema5"},{"type":"null"}]},"voterApp":{"anyOf":[{"$ref":"#/$defs/__schema5"},{"type":"null"}]}},"additionalProperties":false},
    "contestantApp": {"type":"object","properties":{"questions":{"type":"object","properties":{"hideVideo":{"type":"boolean"},"hideHero":{"type":"boolean"}},"additionalProperties":false},"nominations":{"type":"object","properties":{"hideElectionSymbol":{"type":"boolean"}},"additionalProperties":false},"servedEntityTypes":{"$ref":"#/$defs/__schema6"}},"additionalProperties":false},
    "analytics": {"type":"object","properties":{"trackEvents":{"type":"boolean"},"enabled":{"type":"boolean"},"consentMode":{"type":"string","enum":["gated","free"]},"visitIdMode":{"type":"string","enum":["memory","none"]}},"additionalProperties":false},
    "mail": {"type":"object","properties":{"senderName":{"$ref":"#/$defs/__schema10"}},"additionalProperties":false},
    "admin": {"type":"object","properties":{"email":{"type":"string","format":"email","pattern":"^(?:[A-Za-z0-9_'+\\-]+\\.)*[A-Za-z0-9_'+\\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\\-]*\\.)+[A-Za-z]{2,}$"}},"additionalProperties":false},
    "privacy": {"type":"object","properties":{"controllerName":{"type":"string","maxLength":200},"contactEmail":{"type":"string","format":"email","pattern":"^(?:[A-Za-z0-9_'+\\-]+\\.)*[A-Za-z0-9_'+\\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\\-]*\\.)+[A-Za-z]{2,}$"},"dataProtectionOfficer":{"type":"string","maxLength":200},"supervisoryAuthority":{"type":"string","maxLength":200},"supervisoryAuthorityUrl":{"type":"string","maxLength":2000,"format":"uri"},"processors":{"$ref":"#/$defs/__schema2"},"aiProcessing":{"type":"boolean"},"deleteContestantDataOn":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"}},"additionalProperties":false},
    "ext": {"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"$ref":"#/$defs/__schema11"}},
    "testConditions": {"type":"object","propertyNames":{"type":"string","pattern":"^[A-Za-z0-9_-]{1,64}$"},"additionalProperties":{"type":"object","properties":{"survey":{"type":"object","properties":{"linkTemplate":{"type":"string","minLength":1},"showIn":{"type":"array","items":{"type":"string","enum":["frontpage","entityDetails","navigation","resultsPopup"]}}},"required":["linkTemplate"],"additionalProperties":false},"entityDetails":{"type":"object","properties":{"contents":{"type":"object","properties":{"candidate":{"type":"array","items":{"type":"string"}},"organization":{"type":"array","items":{"type":"string"}},"alliance":{"type":"array","items":{"type":"string"}}},"additionalProperties":false},"showMissingElectionSymbol":{"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"type":"boolean"}},"showMissingAnswers":{"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"type":"boolean"}}},"additionalProperties":false},"header":{"type":"object","properties":{"showFeedback":{"type":"boolean"},"showHelp":{"type":"boolean"},"showShare":{"type":"boolean"},"background":{"type":"string","enum":["base-100","base-200","base-300"]}},"additionalProperties":false},"footer":{"type":"object","properties":{"showCredit":{"type":"boolean"}},"additionalProperties":false},"video":{"type":"object","properties":{"waitingLoop":{"type":"boolean"},"startMode":{"type":"string","enum":["autoplay","click"]}},"additionalProperties":false},"frontPage":{"type":"object","properties":{"showSteps":{"type":"boolean"},"skipIntro":{"type":"boolean"}},"additionalProperties":false},"answerSaving":{"type":"object","properties":{"prompt":{"type":"string","enum":["beforeQuestions","popup","never"]},"saveByDefault":{"type":"boolean"},"expireFrom":{"type":"string","enum":["lastElection","lastChange"]},"expireAfterDays":{"type":"integer","minimum":0,"maximum":9007199254740991}},"additionalProperties":false},"answerEditing":{"type":"object","properties":{"inResults":{"type":"boolean"},"showResultsPreview":{"type":"boolean"},"inEntityDetails":{"type":"boolean"},"inComparison":{"type":"boolean"}},"additionalProperties":false},"bookmarks":{"type":"object","properties":{"enabled":{"type":"boolean"},"comparison":{"type":"boolean"}},"additionalProperties":false},"about":{"type":"object","properties":{"showOrganizationMatching":{"type":"boolean"},"showSource":{"type":"boolean"}},"additionalProperties":false},"info":{"type":"object","properties":{"showElectionDate":{"type":"boolean"}},"additionalProperties":false},"intro":{"type":"object","properties":{"showSteps":{"type":"boolean"}},"additionalProperties":false},"entities":{"type":"object","properties":{"hideIfMissingAnswers":{"type":"object","properties":{"candidate":{"type":"boolean"},"organization":{"type":"boolean"}},"additionalProperties":false},"showAllNominations":{"type":"boolean"}},"additionalProperties":false},"matching":{"type":"object","properties":{"minimumAnswers":{"type":"number"},"organizationMatching":{"type":"string","enum":["none","answersOnly","impute"]},"questionWeights":{"$ref":"#/$defs/__schema0"},"distanceMetric":{"type":"string","enum":["manhattan","euclidean"]}},"additionalProperties":false},"questions":{"type":"object","properties":{"allowPinning":{"type":"boolean"},"categoryIntros":{"type":"object","properties":{"allowSkip":{"type":"boolean"},"show":{"type":"boolean"}},"additionalProperties":false},"interactiveInfo":{"type":"object","properties":{"enabled":{"type":"boolean"}},"additionalProperties":false},"questionsIntro":{"type":"object","properties":{"allowCategorySelection":{"type":"boolean"},"show":{"type":"boolean"}},"additionalProperties":false},"showCategoryTags":{"type":"boolean"},"showResultsLink":{"type":"boolean"},"autoAdvance":{"type":"boolean"},"resultsPreview":{"type":"object","properties":{"enabled":{"type":"boolean"},"entityType":{"type":"string","enum":["candidate","organization"]},"numResults":{"type":"integer","minimum":1,"maximum":9007199254740991},"minimumAnswers":{"type":"integer","minimum":0,"maximum":9007199254740991},"electionId":{"type":"string"},"contents":{"type":"array","items":{"type":"string"}},"initiallyOpen":{"type":"boolean"}},"additionalProperties":false},"showQuestionNumber":{"type":"boolean"},"showArgumentsInBasicInfo":{"type":"boolean"}},"additionalProperties":false},"results":{"type":"object","properties":{"cardContents":{"type":"object","properties":{"candidate":{"type":"array","items":{"$ref":"#/$defs/__schema3"}},"organization":{"type":"array","items":{"$ref":"#/$defs/__schema3"}},"alliance":{"type":"array","items":{"$ref":"#/$defs/__schema3"}}},"additionalProperties":false},"sections":{"minItems":1,"type":"array","items":{"$ref":"#/$defs/__schema12"}},"showFeedbackPopup":{"type":"number"},"showSurveyPopup":{"type":"number"}},"additionalProperties":false},"elections":{"type":"object","properties":{"disallowSelection":{"type":"boolean"},"showElectionTags":{"type":"boolean"},"startFromConstituencyGroup":{"type":"string"},"fewNominationsWarning":{"type":"object","properties":{"thresholds":{"type":"object","propertyNames":{"type":"string","enum":["candidate","organization"]},"additionalProperties":{"type":"integer","minimum":1,"maximum":9007199254740991}},"showIn":{"type":"array","items":{"type":"string","enum":["results","picker"]}}},"additionalProperties":false}},"additionalProperties":false},"access":{"type":"object","properties":{"contestantApp":{"type":"boolean"},"underMaintenance":{"type":"boolean"},"contestantEditing":{"type":"string","enum":["open","nominationsLocked","locked"]},"contestantSecondFactor":{"type":"string","enum":["off","optional","required"]}},"additionalProperties":false},"notifications":{"type":"object","properties":{"contestantApp":{"anyOf":[{"$ref":"#/$defs/__schema5"},{"type":"null"}]},"voterApp":{"anyOf":[{"$ref":"#/$defs/__schema5"},{"type":"null"}]}},"additionalProperties":false},"contestantApp":{"type":"object","properties":{"questions":{"type":"object","properties":{"hideVideo":{"type":"boolean"},"hideHero":{"type":"boolean"}},"additionalProperties":false},"nominations":{"type":"object","properties":{"hideElectionSymbol":{"type":"boolean"}},"additionalProperties":false},"servedEntityTypes":{"$ref":"#/$defs/__schema6"}},"additionalProperties":false},"analytics":{"type":"object","properties":{"trackEvents":{"type":"boolean"},"enabled":{"type":"boolean"},"consentMode":{"type":"string","enum":["gated","free"]},"visitIdMode":{"type":"string","enum":["memory","none"]}},"additionalProperties":false},"mail":{"type":"object","properties":{"senderName":{"$ref":"#/$defs/__schema10"}},"additionalProperties":false},"admin":{"type":"object","properties":{"email":{"type":"string","format":"email","pattern":"^(?:[A-Za-z0-9_'+\\-]+\\.)*[A-Za-z0-9_'+\\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\\-]*\\.)+[A-Za-z]{2,}$"}},"additionalProperties":false},"privacy":{"type":"object","properties":{"controllerName":{"type":"string","maxLength":200},"contactEmail":{"type":"string","format":"email","pattern":"^(?:[A-Za-z0-9_'+\\-]+\\.)*[A-Za-z0-9_'+\\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\\-]*\\.)+[A-Za-z]{2,}$"},"dataProtectionOfficer":{"type":"string","maxLength":200},"supervisoryAuthority":{"type":"string","maxLength":200},"supervisoryAuthorityUrl":{"type":"string","maxLength":2000,"format":"uri"},"processors":{"$ref":"#/$defs/__schema2"},"aiProcessing":{"type":"boolean"},"deleteContestantDataOn":{"type":"string","format":"date","pattern":"^(?:(?:\\d\\d[2468][048]|\\d\\d[13579][26]|\\d\\d0[48]|[02468][048]00|[13579][26]00)-02-29|\\d{4}-(?:(?:0[13578]|1[02])-(?:0[1-9]|[12]\\d|3[01])|(?:0[469]|11)-(?:0[1-9]|[12]\\d|30)|(?:02)-(?:0[1-9]|1\\d|2[0-8])))$"}},"additionalProperties":false},"ext":{"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"$ref":"#/$defs/__schema13"}}},"additionalProperties":false}}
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
