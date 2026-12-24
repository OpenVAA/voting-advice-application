# Branding editor components

The components of the Admin App's branding page (`routes/admin/[[project=uuid]]/(protected)/branding`). Each posts to the page's form actions through the page's one enhance callback, and the server checks every value and file again.

| Component              | Purpose                                                                                                                                                                                                                                                             |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BrandingImageField`   | One light or dark image of `ImageSlotForm`, `PartnerLogoForm` or `BrandingLocaleImages`: the image input in its own scheme and the Remove of a stored image.                                                                                                        |
| `BrandingLocaleImages` | The replacement images per language of `ImageSlotForm` and `PartnerLogoForm`: a disclosure with a light and a dark `BrandingImageField` for each locale the project offers.                                                                                         |
| `ColorForm`            | The colours group: the brand colours and the tint, the dark scheme derived or set by hand, the overrides and the contrast check.                                                                                                                                    |
| `ContrastCheck`        | The colour form's contrast summary and tables, read from one `evaluateTheme` evaluation.                                                                                                                                                                            |
| `FontForm`             | The font group: the name, the style and the woff2 files or stylesheet URL.                                                                                                                                                                                          |
| `ImageSlotForm`        | One image slot or content page hero: the light and dark image inputs with their previews and removals, for every slot but the favicon the replacements per locale (each stored one removable), and the alt text of a poster, the link preview image or a page hero. |
| `IssueList`            | The validation issues that no field shows, each by its path and its message, which is marked up as English.                                                                                                                                                         |
| `PartnerLogoList`      | The partner logos in their order, each with its previews, alt text and link, and Edit, Move up, Move down and Remove; Add opens an empty form, disabled at the limit with the reason shown.                                                                         |
| `PartnerLogoForm`      | One partner logo's form: the light and dark logo, the replacements per locale (each stored one removable), the alt text and the link, posted to `savePartnerLogo`. All fields are the shared `Input`.                                                               |

Every form ends in the Admin kit's sticky save row, `FormActions`, which shows the outcome of the form's latest save above Save. The page announces it. `FontForm`, `ImageSlotForm` and `PartnerLogoForm` show each issue of a refused save at the field it concerns, move focus to the first one, and list the others in the save row.

`imageFields.ts` holds how the image forms name their fields' ids and focus the first field in error.

`imageSlotInfo.ts` holds what the editor states about each slot's and the partner logos' file types and size limits and the font files' size limit; they mirror the server's rules.
