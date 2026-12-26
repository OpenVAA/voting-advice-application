# Question interchange format

The question interchange format is one versioned description of a project's question categories and questions, shared by the Admin App's [import and export](/developers-guide/admin-app#import-and-export) and by `@openvaa/dev-seed`. It is defined in `@openvaa/app-shared`, under [`packages/app-shared/src/data/interchange/`](https://github.com/OpenVAA/voting-advice-application/tree/main/packages/app-shared/src/data/interchange), and comes in two forms: a JSON document and a table, written as CSV or XLSX. A file names every row by its external id and no row by its uuid, so a file exported from one project can be imported into another.

## The JSON document

```json
{
  "format": "openvaa-questions",
  "version": 1,
  "question_categories": [
    { "external_id": "cat-economy", "category_type": "opinion", "name": { "en": "Economy", "fi": "Talous" } }
  ],
  "questions": [
    {
      "external_id": "q-taxes",
      "category": "cat-economy",
      "type": "singleChoiceOrdinal",
      "name": { "en": "Taxes should be lowered.", "fi": "Veroja pitää laskea." },
      "choices": [
        { "id": "1", "label": { "en": "Disagree", "fi": "Eri mieltä" }, "normalizableValue": 1 },
        { "id": "2", "label": { "en": "Agree", "fi": "Samaa mieltä" }, "normalizableValue": 2 }
      ]
    }
  ]
}
```

- **Envelope.** `format` is `openvaa-questions` and `version` is `1`, the only version there is. The version is checked first, before the body. A document holds both collections, `question_categories` and `questions`, even when one is empty.
- **Category keys.** `external_id`, `name`, `short_name`, `info`, `color`, `sort_order`, `subtype`, `custom_data`, `category_type` (`opinion` or `info`), `draft`, `elections`, `constituencies`, `election_rounds` and `entity_type`.
- **Question keys.** `external_id`, `type`, `category`, `name`, `short_name`, `info`, `color`, `sort_order`, `subtype`, `custom_data`, `choices`, `settings`, `allow_open`, `required`, `draft`, `elections`, `constituencies`, `election_rounds` and `entity_type`. `type` is one of the database's question types: `text`, `number`, `boolean`, `image`, `date`, `multipleText`, `singleChoiceOrdinal`, `singleChoiceCategorical`, `multipleChoiceCategorical` and `preferenceOrder`.
- **References by external id.** A question's `category`, and the `elections` and `constituencies` of any item, are external ids. A uuid-shaped reference is refused (`uuid_reference`), and so is an empty external id.
- **Forbidden keys.** `id`, `project_id`, `created_at`, `updated_at`, `category_id`, `election_ids`, `constituency_ids` and `image` are refused with `forbidden_key`: the database owns the first four, the format replaces the uuid lists by references, and an image's stored path carries uuids. Any other key the format does not know is refused with `unknown_key`.
- **Localized values.** `name`, `short_name`, `info` and a choice's `label` are objects keyed by locale. A locale outside the ones the reader allows is refused with `invalid_locale`; empty translations are dropped. A choice label may also be plain text, as some stored rows hold it.
- **Choices.** The four choice types require at least two choices, each `{ id, label, normalizableValue? }`, every id a non-blank string, unique within the question (`duplicate_choice_id`, `blank_choice_id`); every other type refuses `choices`. A `singleChoiceOrdinal` choice needs its `normalizableValue`. An ordinal scale whose values are all equal, or a `number` question whose `min` equals its `max` in `custom_data`, is refused with `zero_value_range`. The `minSelections` and `maxSelections` bounds of a `multipleChoiceCategorical` or `preferenceOrder` question, kept in `custom_data`, are checked as the database checks them.
- **`custom_data` is carried whole, apart from its locale keys.** Apart from the selection bounds and the locales of a question's `infoSections`, `terms`, `arguments`, `fillingInfo`, `rangeLabels.top` and `rangeLabels.bottom`, which are checked like other localized values and whose unserved locales are dropped like them, the format does not look inside it. Each of those is a record keyed by locale, of lists or, for `fillingInfo` and the two range labels, of strings. The lists and texts travel as stored, and so does a `fillingInfo` or a range label stored as a plain string.
- **Errors are codes.** An issue carries a `code`, a `path` into the document and `params`; an issue of the table form also carries its 1-based data `row` and its `column`. No issue carries an English message: the reader's caller words each code in its user's language.

`parseQuestionInterchange` reads a whole document and answers either the canonical document or its issues.

## The table form

CSV and XLSX share one layout: a header row, then one row per category, then one row per question, told apart by the `kind` column (`category` or `question`).

- **Columns.** `format_version`, `kind`, `external_id`, `category`, `type`, `category_type`, `draft` and `sort_order`; then one `<field>.<locale>` column for each of `name`, `short_name` and `info` and each locale, such as `name.fi`; then `choices`, `custom_data`, `settings`, `color`, `elections`, `constituencies`, `election_rounds`, `entity_type`, `allow_open`, `required` and `subtype`. Only `format_version`, `kind` and `external_id` must be in the header. A cell of a column that does not apply to the row's kind is refused.
- **Cells.** An empty cell is an absent key. A value that is not a scalar, such as `choices` or `elections`, is one JSON cell. A boolean is `true` or `false` in any letter case. A `sort_order` is a decimal number. Only the non-empty `format_version` cells carry the version, and they must agree.
- **Dotted columns.** A value inside a JSON cell can have a column of its own: `choices.<id>.label.<locale>` for a choice's label, `choices.<id>.normalizableValue`, `custom_data.<key>`, `settings.<key>` and `color.<key>`, with deeper keys joined by dots. The reader folds each dotted value into its JSON cell and refuses a value given twice differently (`conflicting_value`). The Admin App's export offers three Columns settings: `default` gives each localized field and each choice label one column per locale and keeps the choice ids, their order and values in the `choices` cell; `all` also gives each key of `custom_data`, `settings` and `color`, and each choice's value, a column; `none` writes each localized field and `choices` as one JSON cell.
- **Lossless.** Reading back a flattened canonical document gives the same document. JSON stays the only lossless form of a document that is not canonical.

## CSV

- **Writing.** UTF-8 with a byte order mark, CRLF line ends and RFC 4180 quoting, which spreadsheet programs open with the right encoding.
- **Reading.** UTF-8 with or without a byte order mark, any line ends and quoted multiline fields. The delimiter, `,`, `;` or a tab, is taken from the header row, so a file saved by a spreadsheet in a Finnish or Swedish locale, which uses `;`, reads as it is. In a `;`-delimited file a number may be written with a decimal comma, such as `2,5`; the import reads it as a number and says so.
- **Formulas are neutralised.** A text cell that starts with `=`, `+`, `-`, `@`, a tab or a carriage return is written with one leading `'`, so a spreadsheet program never runs a stored text as a formula. The reader removes that `'` again, and a text whose apostrophes are followed by such a character gets one more `'` too, so exporting and importing again gives back exactly the stored text. The `'` an operator sees in such a cell is intentional.

## XLSX

The Admin App's export writes an XLSX workbook by default: the same header and rows as the CSV form, in the first sheet, every cell a text cell. The import reads the first sheet, keeping text untrimmed; a date cell is refused. Workbooks are read and written in the browser, and their libraries are loaded only when a workbook is.

## The workbook form

A format of several collections, such as `openvaa-project`, also has a form with a sheet per collection, named after the collection. `flattenSheets` writes it and `parseImportSheets` reads it, joining the sheets into the table form and reading that with the same rules.

- **Header.** Each sheet has a column per field without `format_version` and `kind`, which the sheet's name makes needless. The version is on the sheet `guide`, in a row `format_version`, and a file without it is read as the current version. Another sheet the format does not know is left out with a notice.
- **Lists.** A cell that holds several external ids or fixed values is written as `area-1, area-2`. The JSON list is read too, here and in the table form.
- **Constituency groups.** A constituency names its groups in a `constituency_groups` column of its own sheet, and the sheet of groups has no `constituencies` column. The format's `sheetLinks` says which links are turned around so. A group that the column names must have a row of its own or be stored, and a stored link that the column leaves out is kept unless the admin chooses to remove it.
- **Choices.** A question's choices are declared by the columns `choices.<id>.label.<locale>` alone, in their order, and the choices of a `singleChoiceOrdinal` question without any `normalizableValue` get 1, 2, 3 and so on. A `choices` column is there only when a stored question has something the choice columns cannot hold.
- **Dates.** A date cell is read as `YYYY-MM-DD`.
- **Issues.** Each row and issue carries its `place`, the sheet and the row as the spreadsheet program numbers it.

## Importing into stored questions

The Admin App's import reads a file as a patch rather than as a whole document: each item says only what it changes about the row of the same external id.

- **Absent means unchanged.** An absent key, an empty cell and an empty list leave the stored value as it is. Localized values and choice labels merge per locale, and `custom_data` and `settings` key by key.
- **`#CLEAR`.** A cell, or a JSON string value, that is exactly `#CLEAR` clears a stored value: an optional key (`short_name`, `info`, `color`, `subtype`, the scope lists, `allow_open`, `required`) or one locale of a localized value or of a choice label. On a value that cannot be empty (`name` as a whole, `type`, `category`, `category_type`, `external_id`, `draft`, `sort_order`) it is refused with `clear_required`, and inside `custom_data`, `settings` and the choice structure with `clear_not_allowed`. A value that is the token apart from case or surrounding spaces, such as `#clear`, is refused with `near_clear_token` rather than taken as text. To store the text `#CLEAR`, write `'#CLEAR`, which is what the export writes for it. A whole document, as dev-seed reads it, has nothing to clear and refuses the token.
- **Rows are reported, not thrown.** A problem with the file as a whole, such as an unknown format, version or column, refuses the file. A problem with one row comes back beside the rows that are accepted, so the preview can list every error at once.
- **Unserved locales.** Text in a locale the format knows but the project does not serve is dropped, with one `unservedLocales` notice; a locale the format does not know is refused with `invalid_locale`. The export, likewise, leaves out stored text in locales the project does not serve, and the import keeps that stored text when it writes.
- **Limits.** At most 5,000 items, and a file of at most 5 MB.

How the import plans and writes the result is described in the Admin App's [Import and export](/developers-guide/admin-app#import-and-export), and the database function it calls in [Data import and deletion](/developers-guide/backend/data-import-and-deletion#question-import).

## Loading a file with dev-seed

`yarn db:seed --template` also takes an interchange file: a `.json` file whose `format` is `openvaa-questions`, or a `.csv` file in the table form. dev-seed parses it whole and writes exactly the file's categories and questions through `bulk_import`, with no synthetic rows.

```bash
yarn db:seed --template "$PWD/questions.json" --external-id-prefix ixq_
yarn db:seed --template "$PWD/questions.csv" --external-id-prefix ixq_
yarn db:seed:teardown --prefix ixq_
```

Every row's external id, and a question's reference to a category in the same file, get the prefix; `elections` and `constituencies` references do not, and the rows they name must already be in the project. Every other key is written as the file states it, except that a row without `draft` is created as a draft, as the Admin App import creates one. An invalid file is refused before any write. See [Seed data (dev-seed)](/developers-guide/development/seed-data) and the package's README.
