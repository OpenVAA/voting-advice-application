# Phase 353: Contestants' Second Factor, Rule and Setting — Context

## What was found

- `private.second_factor_owed()` is per caller and deployment: `user_can` skips every grant whose scope is not `entity` while it is true, and counts entity grants always (`301-auth-functions.sql`, "CONTINUE WHEN v_second_factor_owed AND g.scope <> 'entity'"). That was the operator's earlier decision; this phase changes it per project.
- A contestant's grant names its entity, and `private.entity_project_id(type, id)` gives the project, so the rule can be per project inside the same loop.
- `private.deployment_settings.admin_second_factor` (`109-deployment-settings.sql`) is the model for the floor.
- Settings are stored per project and validated by `private.stored_settings_schema`, generated from the settings schema (`yarn workspace @openvaa/app-shared generate:stored-shape`). The group `access` exists.
- `get_caller_second_factor()` answers `{enrolled, owed, required}` for the caller with no project.

## Shape

1. Setting `access.contestantSecondFactor: 'off' | 'optional' | 'required'`, default `off`, with a label and help text in every locale, in the group the schema-driven settings page shows.
2. `private.deployment_settings.contestant_second_factor` with the same three values, default `off`; `private.contestant_second_factor(project_id)` returns the stricter of the two.
3. `private.entity_grant_owes_second_factor(project_id)`: true when the session is not aal2 and either the project's effective value is `required`, or it is `optional` and the account has a verified factor. `user_can` skips an entity grant for which it is true. Every other function that reads entity grants directly (found by the project-scope assert scripts and a grep of `scope = 'entity'`) asks the same helper; the plan lists them before any change.
4. A connected program's token: `private.second_factor_owed` already reads `program_access.allowed_with_second_factor`; the new helper does the same.
5. Test entities are exempt through a helper `admin-components` names in its step 8; until then a private function that answers false, replaced at the merge.
6. `get_caller_second_factor(p_project_id uuid DEFAULT NULL)` adds the project's effective value and whether the session owes it there.

## Choices for the operator (defaults assumed)

- **Defaults.** Upstream: project `off`, floor `off`, so no deployment changes behaviour at the update. vaa-saas then sets its floor to `optional` in its own deploy. Say if upstream should default to `optional`.
- **`optional` with a factor present.** Default: once a contestant has added a factor it is asked for, as for administrators.
- **Who may change the setting.** Default: whoever may edit the project's settings today; turning `required` on shows how many contestants have no factor yet.

## Tests

pgTAP only in this phase: the matrix of three values × floor × aal × with and without a factor, on two projects for one account.
