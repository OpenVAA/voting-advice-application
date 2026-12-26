---
'@openvaa/app-shared': minor
---

Add the workbook form of a whole project: `flattenSheets` and `parseImportSheets` write and read an interchange format as one sheet per collection, and `projectSheets` holds the project's sheets, where a constituency names its groups in a column of its own. List cells such as `a, b` are read and written in CSV and workbooks. Add `interchangeJsonSchema`, the JSON schema of any interchange format.
