# Contexts

> See also the online doc [Contexts](https://openvaa.org/developers-guide/frontend/contexts) (or [locally](</apps/docs/src/routes/(content)/developers-guide/frontend/contexts/+page.md>))

This directory contains context providers for managing application state throughout the OpenVAA frontend, including:

- `DataContext` - Access to the `@openvaa/data` model
- `VoterContext` - Voter state (answers, results)
- `FilterContext` - The active entity filters of the results view, set up by `VoterContext`
- `ContestantContext` - Contestant App state: the signed-in user, the entities they may edit and the one being edited
- `AppContext` - Application settings
- `I18nContext` - Localization
- `ComponentContext` - Component state
- `AuthContext` - Authentication state
- `LayoutContext` - Layout state
- `AdminContext` - Admin functionality

See the documentation for detailed information on how to use these contexts.
