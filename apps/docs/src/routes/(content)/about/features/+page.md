# Features

A non-exhaustive list of the application features.

> See also [Application settings and features](/publishers-guide/app-settings).

### Localization

- All texts used in the application are localizable
- All text properties of the data are localizable
- Translations can be easily overridden term by term
- Automatic serving of requested locale to users if available
- Currently available in
  - Danish
  - English
  - Estonian
  - Finnish
  - French
  - Luxembourgish
  - Swedish
- English, Finnish and Swedish are offered by default; see [Supported locales](/developers-guide/localization/supported-locales) for adding the others

### Accessibility

- WCAG 2.1 AA compliant
- Automatic color contrast tuning for user-specified colors
- Mobile first design
- Light and dark mode enabled

### Customization

- Fonts, colors, logos and images, editable per project in the Admin App with a contrast check
- Partner logos on the front page and the sign-in pages
- A different logo or image for any language
- Share button and link previews with the project's own image
- Questions and question categories
- Available entity types
- Result sections
- Content of entity cards in lists and in the details view
- Numerous other settings which can be edited in real time via the backend
- Further customization available by editing the source code

### Data Input

- Using Supabase Studio
- Using a json import tool
- Using a custom Admin UI (to be added in [`0.2 Akita`](/about/roadmap))

### Elections and Constituencies

- Multiple simultaneous elections
  - Users may be given the option to select which elections they want to get recommendations for or all can be automatically included
  - Elections without any nominations are shown but cannot be selected, and the only election with nominations is selected automatically
- Optional warning where an election has few candidates or parties, on the election and constituency pickers and above the results, with a configurable threshold per entity type
- Multiple election rounds
- Different constituency groups for elections
- Hierarchical constituencies, e.g. regions containing municipalities
  - When users select their constituency, the hierarchies are used to automatically select parent constituencies

### Statements or Questions

- Support for separate info and opinion questions
  - Opinion questions are used in calculating the matches
  - Info questions are shown in candidate or party profiles and can be used for filtering
- Opinion question types
  - Ordinal questions, e.g. Likert with full configurability (number of options, their labels and distances)
  - Categorical questions
  - Boolean
  - Preference order (ranking), complete or partial, e.g. ‘rank your top 3’, with optional labels for the top and the bottom of the ranking
  - Number
- Info question types
  - Text
  - Number
  - Boolean
  - Categorical
  - Categorical with multiple selections
  - Date
  - Website link
  - Multiple-item text
  - Preference order (ranking)
  - Image (partial support)
- Candidate portrait or Party logo
- Question categories
- Arbitrary ordering
- Questions or question categories that are specific to an election, constituency or type of entity
- Entities’ answers to question can be supplemented by a (translatable) open answer
- Background information for questions
  - Rich text
  - Can be separated into multiple sections
  - Video content with captions, a transcript and viewer settings
  - Term definitions
  - AI-generated information (Experimental)
  - Optionally, the pros and cons inside the basic info as well as in the extended info
- Optional overall question number, e.g. ‘Question 3/20’, in the question heading

### Entities

- Candidates
- Parties, i.e., Organizations
- Electoral Alliances
- Party Factions (partial support), e.g. those in _ley de lemas_ systems

### Matching algorithm

- Separated in an independent module
- Based on a generic mathematical model (multidimensional space) and fully extensible within its confines
- Distance calculation methods:
  - Manhattan
  - Directional
  - Euclidean
- Manhattan or Euclidean distance chosen per project with a setting
- Sub-category matching, e.g., by Question category
- Optional results preview: real-time display of the top results while answering statements
- Optional statement weighting by voters, with preset or configurable weight options that apply to both the overall and the category match scores

### Contestant application

- Full application for candidates with which they can enter their data and opinions
- Support for multi-lingual input
- Optional support for self-registration using bank authentication
- Profile questions grouped under their categories when they span more than one category
- Long text answers saved as they are typed, with no separate save step
- All opinion statements answerable on one page, saved with one press
- The chosen values of an ordered multiple choice reorderable with Move up and Move down buttons, by pointer or keyboard

### Feedback and analytics

- Built-in feedback form
- Configurable user survey prompt for research purposes
- Test conditions and a tracking id in the link for research
- Optional usage analytics through the application's own endpoint, with the provider chosen by server configuration (a structured server log or PostHog); the browser loads no third-party analytics script
  - A page-view count without identifiers, and optionally detailed usage events
  - Consent to detailed events is asked by default; a deployment can be configured to collect without asking, and whether that is permitted is for the deployer to determine
