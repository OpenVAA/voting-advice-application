--------------------------------------------------------------------------------
-- The database holds the shape of a project's settings, branding and texts
--
-- WHAT IT ADDS. The extension pg_jsonschema; private.stored_settings_schema and private.stored_customization_schema, which return the app's own schemas of the two columns as JSON Schema; and the trigger enforce_app_settings_shape on public.app_settings, which refuses with 23514 a write that adds or changes a member to a shape the app cannot read.
--
-- WHAT IT CHANGES. merge_jsonb_column takes the paths whose value it replaces whole.
--
-- WHAT IT LEAVES. Stored rows. A member no write changes is not judged, whatever its shape.
--------------------------------------------------------------------------------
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
    "ext": {"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"$ref":"#/$defs/__schema11"}},
    "testConditions": {"type":"object","propertyNames":{"type":"string","pattern":"^[A-Za-z0-9_-]{1,64}$"},"additionalProperties":{"type":"object","properties":{"survey":{"type":"object","properties":{"linkTemplate":{"type":"string","minLength":1},"showIn":{"type":"array","items":{"type":"string","enum":["frontpage","entityDetails","navigation","resultsPopup"]}}},"required":["linkTemplate"],"additionalProperties":false},"entityDetails":{"type":"object","properties":{"contents":{"type":"object","properties":{"candidate":{"type":"array","items":{"type":"string"}},"organization":{"type":"array","items":{"type":"string"}},"alliance":{"type":"array","items":{"type":"string"}}},"additionalProperties":false},"showMissingElectionSymbol":{"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"type":"boolean"}},"showMissingAnswers":{"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"type":"boolean"}}},"additionalProperties":false},"header":{"type":"object","properties":{"showFeedback":{"type":"boolean"},"showHelp":{"type":"boolean"},"showShare":{"type":"boolean"},"background":{"type":"string","enum":["base-100","base-200","base-300"]}},"additionalProperties":false},"footer":{"type":"object","properties":{"showCredit":{"type":"boolean"}},"additionalProperties":false},"video":{"type":"object","properties":{"waitingLoop":{"type":"boolean"},"startMode":{"type":"string","enum":["autoplay","click"]}},"additionalProperties":false},"frontPage":{"type":"object","properties":{"showSteps":{"type":"boolean"},"skipIntro":{"type":"boolean"}},"additionalProperties":false},"about":{"type":"object","properties":{"showOrganizationMatching":{"type":"boolean"},"showSource":{"type":"boolean"}},"additionalProperties":false},"info":{"type":"object","properties":{"showElectionDate":{"type":"boolean"}},"additionalProperties":false},"intro":{"type":"object","properties":{"showSteps":{"type":"boolean"}},"additionalProperties":false},"entities":{"type":"object","properties":{"hideIfMissingAnswers":{"type":"object","properties":{"candidate":{"type":"boolean"},"organization":{"type":"boolean"}},"additionalProperties":false},"showAllNominations":{"type":"boolean"}},"additionalProperties":false},"matching":{"type":"object","properties":{"minimumAnswers":{"type":"number"},"organizationMatching":{"type":"string","enum":["none","answersOnly","impute"]},"questionWeights":{"$ref":"#/$defs/__schema0"},"distanceMetric":{"type":"string","enum":["manhattan","euclidean"]}},"additionalProperties":false},"questions":{"type":"object","properties":{"categoryIntros":{"type":"object","properties":{"allowSkip":{"type":"boolean"},"show":{"type":"boolean"}},"additionalProperties":false},"interactiveInfo":{"type":"object","properties":{"enabled":{"type":"boolean"}},"additionalProperties":false},"questionsIntro":{"type":"object","properties":{"allowCategorySelection":{"type":"boolean"},"show":{"type":"boolean"}},"additionalProperties":false},"showCategoryTags":{"type":"boolean"},"showResultsLink":{"type":"boolean"},"autoAdvance":{"type":"boolean"},"resultsPreview":{"type":"object","properties":{"enabled":{"type":"boolean"},"entityType":{"type":"string","enum":["candidate","organization"]},"numResults":{"type":"integer","minimum":1,"maximum":9007199254740991},"minimumAnswers":{"type":"integer","minimum":0,"maximum":9007199254740991},"electionId":{"type":"string"},"contents":{"type":"array","items":{"type":"string"}},"initiallyOpen":{"type":"boolean"}},"additionalProperties":false},"showQuestionNumber":{"type":"boolean"},"showArgumentsInBasicInfo":{"type":"boolean"}},"additionalProperties":false},"results":{"type":"object","properties":{"cardContents":{"type":"object","properties":{"candidate":{"type":"array","items":{"$ref":"#/$defs/__schema3"}},"organization":{"type":"array","items":{"$ref":"#/$defs/__schema3"}},"alliance":{"type":"array","items":{"$ref":"#/$defs/__schema3"}}},"additionalProperties":false},"sections":{"minItems":1,"type":"array","items":{"$ref":"#/$defs/__schema12"}},"showFeedbackPopup":{"type":"number"},"showSurveyPopup":{"type":"number"}},"additionalProperties":false},"elections":{"type":"object","properties":{"disallowSelection":{"type":"boolean"},"showElectionTags":{"type":"boolean"},"startFromConstituencyGroup":{"type":"string"},"fewNominationsWarning":{"type":"object","properties":{"thresholds":{"type":"object","propertyNames":{"type":"string","enum":["candidate","organization"]},"additionalProperties":{"type":"integer","minimum":1,"maximum":9007199254740991}},"showIn":{"type":"array","items":{"type":"string","enum":["results","picker"]}}},"additionalProperties":false}},"additionalProperties":false},"access":{"type":"object","properties":{"contestantApp":{"type":"boolean"},"underMaintenance":{"type":"boolean"},"contestantEditing":{"type":"string","enum":["open","nominationsLocked","locked"]}},"additionalProperties":false},"notifications":{"type":"object","properties":{"contestantApp":{"anyOf":[{"$ref":"#/$defs/__schema5"},{"type":"null"}]},"voterApp":{"anyOf":[{"$ref":"#/$defs/__schema5"},{"type":"null"}]}},"additionalProperties":false},"contestantApp":{"type":"object","properties":{"questions":{"type":"object","properties":{"hideVideo":{"type":"boolean"},"hideHero":{"type":"boolean"}},"additionalProperties":false},"nominations":{"type":"object","properties":{"hideElectionSymbol":{"type":"boolean"}},"additionalProperties":false},"servedEntityTypes":{"$ref":"#/$defs/__schema6"}},"additionalProperties":false},"analytics":{"type":"object","properties":{"trackEvents":{"type":"boolean"},"enabled":{"type":"boolean"},"consentMode":{"type":"string","enum":["gated","free"]},"visitIdMode":{"type":"string","enum":["memory","none"]}},"additionalProperties":false},"mail":{"type":"object","properties":{"senderName":{"$ref":"#/$defs/__schema10"}},"additionalProperties":false},"admin":{"type":"object","properties":{"email":{"type":"string","format":"email","pattern":"^(?:[A-Za-z0-9_'+\\-]+\\.)*[A-Za-z0-9_'+\\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\\-]*\\.)+[A-Za-z]{2,}$"}},"additionalProperties":false},"ext":{"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"$ref":"#/$defs/__schema13"}}},"additionalProperties":false}}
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

REVOKE
EXECUTE ON FUNCTION private.stored_settings_schema ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

-- stored_customization_schema: `StoredCustomizationSchema`
CREATE OR REPLACE FUNCTION private.stored_customization_schema () RETURNS json LANGUAGE sql IMMUTABLE
SET
  search_path = '' AS $schema$
SELECT $json${
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "additionalProperties": false,
  "properties": {
    "publisherName": {"$ref":"#/$defs/__schema0"},
    "publisherLogo": {"anyOf":[{"type":"object","properties":{"path":{"$ref":"#/$defs/__schema1"},"pathDark":{"$ref":"#/$defs/__schema2"},"width":{"$ref":"#/$defs/__schema3"},"height":{"$ref":"#/$defs/__schema4"},"focalPoint":{"$ref":"#/$defs/__schema5"},"byLocale":{"$ref":"#/$defs/__schema6"}},"required":["path"],"additionalProperties":false},{"type":"null"}]},
    "poster": {"anyOf":[{"$ref":"#/$defs/__schema8"},{"type":"null"}]},
    "contestantPoster": {"anyOf":[{"$ref":"#/$defs/__schema8"},{"type":"null"}]},
    "translationOverrides": {"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"$ref":"#/$defs/__schema0"}},
    "contestantAppFAQ": {"type":"array","items":{"type":"object","properties":{"question":{"$ref":"#/$defs/__schema0"},"answer":{"$ref":"#/$defs/__schema0"}},"required":["question","answer"],"additionalProperties":false}},
    "theme": {"type":"object","properties":{"light":{"$ref":"#/$defs/__schema9"},"dark":{"$ref":"#/$defs/__schema9"}},"required":["light"],"additionalProperties":false},
    "font": {"oneOf":[{"type":"object","properties":{"source":{"$ref":"#/$defs/__schema11"},"family":{"$ref":"#/$defs/__schema12"},"style":{"$ref":"#/$defs/__schema13"},"faces":{"$ref":"#/$defs/__schema14"},"metrics":{"$ref":"#/$defs/__schema18"}},"required":["source","family","style","faces","metrics"],"additionalProperties":false},{"type":"object","properties":{"source":{"type":"string","const":"stylesheet"},"family":{"$ref":"#/$defs/__schema12"},"style":{"type":"string","enum":["sans","serif"]},"stylesheetUrl":{"type":"string","pattern":"^[\\u0000-\\u0008\\u000e-\\u001f]*[Hh][Tt][Tt][Pp][Ss]:[^\\s\"'<>()\\\\]*$"}},"required":["source","family","style","stylesheetUrl"],"additionalProperties":false}]},
    "favicon": {"anyOf":[{"$ref":"#/$defs/__schema7"},{"type":"null"}]},
    "adminPoster": {"anyOf":[{"$ref":"#/$defs/__schema8"},{"type":"null"}]},
    "shareImage": {"anyOf":[{"$ref":"#/$defs/__schema8"},{"type":"null"}]},
    "partnerLogos": {"maxItems":12,"type":"array","items":{"$ref":"#/$defs/__schema19"}},
    "pages": {"type":"object","propertyNames":{"type":"string","enum":["about","info","privacy","intro","results"]},"additionalProperties":{"type":"object","properties":{"hero":{"oneOf":[{"type":"object","properties":{"type":{"type":"string","const":"emoji"}},"required":["type"],"additionalProperties":false},{"type":"object","properties":{"type":{"type":"string","const":"image"},"image":{"$ref":"#/$defs/__schema8"}},"required":["type","image"],"additionalProperties":false},{"type":"object","properties":{"type":{"type":"string","const":"video"},"video":{"anyOf":[{"type":"object","properties":{"title":{"anyOf":[{"type":"string"},{"type":"object","propertyNames":{"type":"string","minLength":1},"additionalProperties":{"type":"string"}}]},"sources":{"minItems":1,"type":"array","items":{"type":"string","pattern":"^(\\/(?![/\\\\])|https?:\\/\\/)"}},"poster":{"type":"string","pattern":"^(\\/(?![/\\\\])|https?:\\/\\/)"},"captions":{"anyOf":[{"type":"string","pattern":"^(\\/(?![/\\\\])|https?:\\/\\/)"},{"type":"object","propertyNames":{"type":"string","minLength":1},"additionalProperties":{"anyOf":[{"type":"string","const":""},{"type":"string","pattern":"^(\\/(?![/\\\\])|https?:\\/\\/)"}]}}]},"noSpeech":{"type":"boolean","const":true},"description":{"anyOf":[{"type":"string"},{"type":"object","propertyNames":{"type":"string","minLength":1},"additionalProperties":{"type":"string"}}]},"transcript":{"anyOf":[{"type":"string"},{"type":"object","propertyNames":{"type":"string","minLength":1},"additionalProperties":{"type":"string"}}]},"waitingSources":{"type":"array","items":{"type":"string","pattern":"^(\\/(?![/\\\\])|https?:\\/\\/)"}},"aspectRatio":{"type":"number","exclusiveMinimum":0},"alignment":{"type":"string","enum":["center","top","bottom","left","right","top-left","top-right","bottom-left","bottom-right"]}},"required":["title","sources","poster"],"additionalProperties":false},{"type":"object","propertyNames":{"type":"string","minLength":1},"additionalProperties":{"type":"object","properties":{"title":{"anyOf":[{"type":"string"},{"type":"object","propertyNames":{"type":"string","minLength":1},"additionalProperties":{"type":"string"}}]},"sources":{"minItems":1,"type":"array","items":{"type":"string","pattern":"^(\\/(?![/\\\\])|https?:\\/\\/)"}},"poster":{"type":"string","pattern":"^(\\/(?![/\\\\])|https?:\\/\\/)"},"captions":{"anyOf":[{"type":"string","pattern":"^(\\/(?![/\\\\])|https?:\\/\\/)"},{"type":"object","propertyNames":{"type":"string","minLength":1},"additionalProperties":{"anyOf":[{"type":"string","const":""},{"type":"string","pattern":"^(\\/(?![/\\\\])|https?:\\/\\/)"}]}}]},"noSpeech":{"type":"boolean","const":true},"description":{"anyOf":[{"type":"string"},{"type":"object","propertyNames":{"type":"string","minLength":1},"additionalProperties":{"type":"string"}}]},"transcript":{"anyOf":[{"type":"string"},{"type":"object","propertyNames":{"type":"string","minLength":1},"additionalProperties":{"type":"string"}}]},"waitingSources":{"type":"array","items":{"type":"string","pattern":"^(\\/(?![/\\\\])|https?:\\/\\/)"}},"aspectRatio":{"type":"number","exclusiveMinimum":0},"alignment":{"type":"string","enum":["center","top","bottom","left","right","top-left","top-right","bottom-left","bottom-right"]}},"required":["title","sources","poster"],"additionalProperties":false},"minProperties":1}]}},"required":["type","video"],"additionalProperties":false},{"type":"object","properties":{"type":{"type":"string","const":"none"}},"required":["type"],"additionalProperties":false}]}},"additionalProperties":false}}
  },
  "$defs": {
    "__schema0": {"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"type":"string"}},
    "__schema1": {"type":"string"},
    "__schema2": {"type":"string"},
    "__schema3": {"type":"number"},
    "__schema4": {"type":"number"},
    "__schema5": {"type":"object","properties":{"x":{"type":"number"},"y":{"type":"number"}},"required":["x","y"],"additionalProperties":false},
    "__schema6": {"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"$ref":"#/$defs/__schema7"}},
    "__schema7": {"type":"object","properties":{"path":{"$ref":"#/$defs/__schema1"},"pathDark":{"$ref":"#/$defs/__schema2"},"width":{"$ref":"#/$defs/__schema3"},"height":{"$ref":"#/$defs/__schema4"},"focalPoint":{"$ref":"#/$defs/__schema5"}},"required":["path"],"additionalProperties":false},
    "__schema8": {"type":"object","properties":{"path":{"$ref":"#/$defs/__schema1"},"pathDark":{"$ref":"#/$defs/__schema2"},"width":{"$ref":"#/$defs/__schema3"},"height":{"$ref":"#/$defs/__schema4"},"focalPoint":{"$ref":"#/$defs/__schema5"},"byLocale":{"$ref":"#/$defs/__schema6"},"alt":{"$ref":"#/$defs/__schema0"}},"required":["path"],"additionalProperties":false},
    "__schema9": {"type":"object","properties":{"primary":{"$ref":"#/$defs/__schema10"},"secondary":{"$ref":"#/$defs/__schema10"},"accent":{"$ref":"#/$defs/__schema10"},"neutral":{"$ref":"#/$defs/__schema10"},"base-100":{"$ref":"#/$defs/__schema10"},"warning":{"$ref":"#/$defs/__schema10"},"tint":{"$ref":"#/$defs/__schema10"},"overrides":{"type":"object","properties":{"primary-content":{"$ref":"#/$defs/__schema10"},"secondary-content":{"$ref":"#/$defs/__schema10"},"accent-content":{"$ref":"#/$defs/__schema10"},"neutral-content":{"$ref":"#/$defs/__schema10"},"base-200":{"$ref":"#/$defs/__schema10"},"base-300":{"$ref":"#/$defs/__schema10"},"base-content":{"$ref":"#/$defs/__schema10"},"info":{"$ref":"#/$defs/__schema10"},"info-content":{"$ref":"#/$defs/__schema10"},"success":{"$ref":"#/$defs/__schema10"},"success-content":{"$ref":"#/$defs/__schema10"},"warning-content":{"$ref":"#/$defs/__schema10"},"error":{"$ref":"#/$defs/__schema10"},"error-content":{"$ref":"#/$defs/__schema10"},"line-color":{"$ref":"#/$defs/__schema10"},"progress-color":{"$ref":"#/$defs/__schema10"},"progress-label-color":{"$ref":"#/$defs/__schema10"}},"additionalProperties":false}},"required":["primary","secondary","accent","neutral","base-100","warning"],"additionalProperties":false},
    "__schema10": {"type":"string","pattern":"^#[0-9a-fA-F]{6}$"},
    "__schema11": {"type":"string","const":"upload"},
    "__schema12": {"type":"string","pattern":"^[A-Za-z0-9 _-]+$"},
    "__schema13": {"type":"string","enum":["sans","serif"]},
    "__schema14": {"minItems":1,"type":"array","items":{"$ref":"#/$defs/__schema15"}},
    "__schema15": {"type":"object","properties":{"path":{"type":"string","pattern":"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\/project\\/branding\\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.woff2$"},"weight":{"anyOf":[{"type":"number","const":400},{"type":"number","const":700},{"type":"object","properties":{"min":{"$ref":"#/$defs/__schema16"},"max":{"$ref":"#/$defs/__schema17"}},"required":["min","max"],"additionalProperties":false}]},"italic":{"type":"boolean"}},"required":["path","weight"],"additionalProperties":false},
    "__schema16": {"type":"integer","minimum":1,"maximum":1000},
    "__schema17": {"type":"integer","minimum":1,"maximum":1000},
    "__schema18": {"type":"object","properties":{"unitsPerEm":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"ascent":{"type":"number"},"descent":{"type":"number"},"lineGap":{"type":"number","minimum":0},"xWidthAvg":{"type":"number","exclusiveMinimum":0}},"required":["unitsPerEm","ascent","descent","lineGap","xWidthAvg"],"additionalProperties":false},
    "__schema19": {"type":"object","properties":{"id":{"type":"string","format":"uuid","pattern":"^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$"},"path":{"type":"string"},"pathDark":{"type":"string"},"byLocale":{"type":"object","propertyNames":{"type":"string"},"additionalProperties":{"$ref":"#/$defs/__schema7"}},"alt":{"$ref":"#/$defs/__schema0"},"href":{"type":"string","pattern":"^[\\u0000-\\u0020]*[Hh][\\t\\n\\r]*[Tt][\\t\\n\\r]*[Tt][\\t\\n\\r]*[Pp][\\t\\n\\r]*[Ss]?[\\t\\n\\r]*:"}},"required":["id","path"],"additionalProperties":false}
  }
}$json$::json;
$schema$;

REVOKE
EXECUTE ON FUNCTION private.stored_customization_schema ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

--------------------------------------------------------------------------------
-- pg_jsonschema extension (JSON Schema validation)
--------------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_jsonschema
WITH
  SCHEMA extensions;

--------------------------------------------------------------------------------
-- enforce_app_settings_shape: a write stores only members of the shape the app's schemas describe
--
-- It holds the top-level members of `settings` and `customization` that the write adds or changes to their schema and refuses the write with SQLSTATE 23514, naming the members and giving the reasons as the detail. A member the write leaves as it was is not judged, and a member it changes is refused only for errors it did not have before, so a value of an older shape does not keep the ones beside it from being saved. Two errors are the same when their messages are equal. The error of a value that may be of several shapes, or null, quotes the whole value, so such a value is judged anew whenever anything in it changes; the error of an object's unknown keys names them all, so several are removed together or not at all. It binds every writer, the service role included.
--
-- A rule the zod schemas hold as code, such as a theme's contrast, is not part of the shape and stays with the app.
--
-- SECURITY DEFINER, so that a writer needs no privilege on the schema functions.
--------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.enforce_app_settings_shape () RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET
  search_path = '' AS $$
DECLARE
  v_column text;
  v_new jsonb;
  v_old jsonb;
  v_schema json;
  v_changed jsonb;
  v_members text;
  v_errors text;
BEGIN
  FOR v_column, v_new, v_old, v_schema IN
    VALUES
      ('settings', NEW.settings, OLD.settings, private.stored_settings_schema()),
      ('customization', NEW.customization, OLD.customization, private.stored_customization_schema())
  LOOP
    CONTINUE WHEN v_new IS NULL OR v_new = v_old;

    IF jsonb_typeof(v_new) <> 'object' THEN
      RAISE EXCEPTION 'app_settings.% must be an object', v_column USING ERRCODE = '23514';
    END IF;
    SELECT COALESCE(jsonb_object_agg(m.key, m.value), '{}'::jsonb) INTO v_changed
    FROM jsonb_each(v_new) m
    WHERE v_old -> m.key IS DISTINCT FROM m.value;

    CONTINUE WHEN extensions.jsonb_matches_schema(v_schema, v_changed);

    -- EXCEPT ALL, since a message does not say where its error is: a second wrong value can give the message of the first.
    SELECT string_agg(DISTINCT m.key, ', ' ORDER BY m.key), string_agg(e.message, '; ' ORDER BY m.key, e.message)
    INTO v_members, v_errors
    FROM jsonb_each(v_changed) m
    CROSS JOIN LATERAL (
      SELECT unnest(extensions.jsonschema_validation_errors(v_schema, json_build_object(m.key, m.value)))
      EXCEPT ALL
      SELECT unnest(extensions.jsonschema_validation_errors(v_schema, json_build_object(m.key, v_old -> m.key)))
      WHERE v_old -> m.key IS NOT NULL
    ) e (message);
    CONTINUE WHEN v_members IS NULL;

    RAISE EXCEPTION 'app_settings.% has a member the app cannot read: %', v_column, v_members
    USING ERRCODE = '23514', DETAIL = v_errors;
  END LOOP;
  RETURN NEW;
END;
$$;

REVOKE
EXECUTE ON FUNCTION private.enforce_app_settings_shape ()
FROM
  PUBLIC,
  anon,
  authenticated,
  service_role;

CREATE TRIGGER enforce_app_settings_shape
BEFORE INSERT OR UPDATE OF settings,
customization ON public.app_settings FOR EACH ROW
EXECUTE FUNCTION private.enforce_app_settings_shape ();

--------------------------------------------------------------------------------
-- merge_jsonb_column: a member replaced whole is cleared in the same statement, so no other shape of it is stored in between
--------------------------------------------------------------------------------
DROP FUNCTION public.merge_jsonb_column (text, text, uuid, jsonb);

CREATE OR REPLACE FUNCTION public.merge_jsonb_column (
  p_table_name text,
  p_column_name text,
  p_row_id uuid,
  p_partial_data jsonb,
  p_replaced_paths text[] DEFAULT '{}'
) RETURNS void LANGUAGE plpgsql SECURITY INVOKER
SET
  search_path = '' AS $$
DECLARE
  v_base text := format('%I', p_column_name);
  v_path text[];
BEGIN
  FOR v_path IN SELECT string_to_array(r.path, '.') FROM unnest(p_replaced_paths) AS r(path) LOOP
    IF p_partial_data #> v_path IS NOT NULL THEN
      v_base := format('%s #- %L::text[]', v_base, v_path);
    END IF;
  END LOOP;

  EXECUTE format(
    'UPDATE public.%I SET %I = public.jsonb_recursive_merge(%s, $1) WHERE id = $2',
    p_table_name, p_column_name, v_base
  ) USING p_partial_data, p_row_id;
END;
$$;

REVOKE
EXECUTE ON FUNCTION public.merge_jsonb_column (text, text, uuid, jsonb, text[])
FROM
  PUBLIC,
  anon;

GRANT
EXECUTE ON FUNCTION public.merge_jsonb_column (text, text, uuid, jsonb, text[]) TO service_role;

GRANT
EXECUTE ON FUNCTION public.merge_jsonb_column (text, text, uuid, jsonb, text[]) TO authenticated;
