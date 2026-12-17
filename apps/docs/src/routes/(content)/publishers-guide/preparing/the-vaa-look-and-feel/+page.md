# What should the VAA look and feel like?

You can customize the look and the text content of the VAA to your liking.

On the visual side this includes:

- main logo
- front page banner image
- emojis or other illustrations for any page, statement or category
- colours, such as those of text, background, links and buttons
- the font used in the application

In addition any text shown in the application can be changed.

The main logo is the publisher logo of the backend's app customization. On a deployment that has its own repository, the logo, the colours and the font can also be supplied by the developers as files and settings under the `instance/` directory: the logo file under `instance/static/`, and the logo's address, the colours and the font in `instance/staticSettings.json`. The publisher logo of the app customization takes precedence over the one in `instance/`. The build checks the format of each colour and warns, without failing, about each text colour below the WCAG 2.1 AA contrast ratio of 4.5:1 against the colour it is drawn on; the deployment must still make each text colour meet 4.5:1 against its colour in both the light and the dark theme. The developers' details are in [Static settings](/developers-guide/configuration/static-settings#instance-overlay).

Furthermore, the application’s source code can be modified to make any edits not listed above.
