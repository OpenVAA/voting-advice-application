---
'@openvaa/data': minor
---

`ordinalScaleIssues` also reports `notMonotonic` when an ordinal question's choice values do not all rise or all fall from each choice to the next. The `SingleChoiceOrdinalQuestion` constructor still throws for `zeroRange` alone.
