# Branding editor components

The components of the Admin App's branding page (`routes/admin/(protected)/branding`). Each posts to the page's form actions through the page's one enhance callback, and the server checks every value and file again.

| Component         | Purpose                                                                                                                                                                                                                             |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ColourForm`      | The colours group: the brand colours and the tint, the dark scheme derived or set by hand, the overrides and the contrast check.                                                                                                    |
| `ContrastCheck`   | The colour form's contrast summary and tables, read from one `evaluateTheme` evaluation.                                                                                                                                            |
| `FontForm`        | The font group: the name, the style and the woff2 files or stylesheet URL.                                                                                                                                                          |
| `ImageSlot`       | One image slot: the light and dark image inputs with their previews and removals, and the alt text of a poster or the link preview image.                                                                                           |
| `PartnerLogoList` | The partner logos in their order, each with its previews, alt text and link, and Edit, Move up, Move down and Remove; Add opens an empty form, disabled at the limit with the reason shown.                                         |
| `PartnerLogoForm` | One partner logo's form: the light and dark logo, a disclosure with a light and dark replacement per locale (each stored one removable), the alt text and the link, posted to `savePartnerLogo`. All fields are the shared `Input`. |

`imageSlotInfo.ts` holds what the editor states about each slot's and the partner logos' file types and size limits; they mirror the server's rules.
