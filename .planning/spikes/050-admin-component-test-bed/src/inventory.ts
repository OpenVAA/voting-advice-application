/** The Admin App's shared components, how many files use each (upstream and the SaaS's own pages), and what this spike suggests. */
export type Part = { name: string; purpose: string; group: string; files: number; plan: 'Changes' | 'Merges' | 'Stays'; note: string };
const list: Array<[string, string, string, number, Part['plan'], string]> = [
  ['AdminPage', 'Page', 'Title, introduction and content of every page', 37, 'Changes', 'Whole width; texts keep the reading width'],
  ['AdminTable', 'Lists', 'Table with sorting and selection', 13, 'Changes', 'Column menus, “…” per row, groups'],
  ['CollectionList', 'Lists', 'Filters, table and pages together', 8, 'Changes', 'Gets the new table'],
  ['FilterBar', 'Lists', 'Row of filters above a table', 2, 'Merges', 'Into the column headers'],
  ['SelectionBar', 'Lists', 'Actions on selected rows', 5, 'Changes', 'Takes the toolbar’s place'],
  ['Pagination', 'Lists', 'Pages of a long list', 1, 'Stays', 'Inside the table'],
  ['EmptyState', 'Lists', 'What a list with nothing in it says', 13, 'Stays', ''],
  ['EditorForm', 'Forms', 'Frame of an editing page', 6, 'Changes', 'Gets the new save bar'],
  ['FormActions', 'Forms', 'Save, Cancel and their messages', 10, 'Changes', 'One bar with one line of state'],
  ['ErrorSummary', 'Forms', 'List of things to fix', 2, 'Merges', 'Into the save bar'],
  ['LeaveDialog', 'Forms', 'Warns about unsaved changes', 5, 'Stays', ''],
  ['LocalizedField', 'Fields', 'One text field per language', 8, 'Merges', 'Into the Candidate App’s multilingual input'],
  ['ChoiceEditor', 'Fields', 'Choices of a question', 1, 'Changes', 'A table with languages as columns'],
  ['FormField', 'Fields', 'Text, number, select and other fields', 52, 'Stays', ''],
  ['CheckboxGroup', 'Fields', 'List of ticks', 13, 'Stays', ''],
  ['Picker', 'Fields', 'Searchable choice from a long list', 6, 'Stays', ''],
  ['DateField', 'Fields', 'Date with a calendar', 2, 'Stays', ''],
  ['ColorField', 'Fields', 'Colour for the light and dark theme', 1, 'Stays', ''],
  ['ImageField', 'Fields', 'Image upload', 2, 'Stays', ''],
  ['SubdomainField', 'Fields', 'Web address of a site', 3, 'Stays', ''],
  ['LanguageSelector', 'Fields', 'Languages for an AI task', 2, 'Stays', ''],
  ['StatusBanner', 'Messages', 'Outcome or notice in a box', 64, 'Stays', ''],
  ['VisibilityNote', 'Messages', 'Says who sees something', 2, 'Merges', 'Into the icon that shows its text'],
  ['PlanNotice', 'Messages', 'What the plan does not include', 2, 'Stays', ''],
  ['SuspendedNotice', 'Messages', 'The project is suspended', 3, 'Stays', ''],
  ['AdminDialog', 'Dialogs', 'Dialog with its buttons', 13, 'Stays', ''],
  ['ConfirmDialog', 'Dialogs', 'Asks before something happens', 24, 'Stays', ''],
  ['FeatureJobs', 'AI tasks', 'Progress of long tasks', 4, 'Stays', ''],
  ['AiDraftReview', 'AI tasks', 'Accept or reject AI’s drafts', 2, 'Stays', '']
];
export const PARTS: Array<Part> = list.map(([name, group, purpose, files, plan, note]) => ({ name, group, purpose, files, plan, note }));
