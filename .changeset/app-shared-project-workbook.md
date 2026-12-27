---
'@openvaa/app-shared': minor
---

Add the workbook form of a whole project: `flattenSheets` and `parseImportSheets` write and read an interchange format as one sheet per collection, and `projectSheets` holds the project's sheets, where a constituency names its groups in a column of its own. List cells such as `a, b` are read in every table form beside the JSON list, and written in the workbook form; the single-table CSV and Excel forms still write a JSON list. Add `interchangeJsonSchema`, the JSON schema of any interchange format, and `draftQuestionIds`, the questions that are drafts themselves or through their category.
