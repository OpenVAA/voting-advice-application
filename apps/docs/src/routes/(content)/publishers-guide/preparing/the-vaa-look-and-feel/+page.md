# What should the VAA look and feel like?

You can customize the look and the text content of the VAA to your liking.

On the visual side this includes:

- main logo
- front page banner image
- partner logos on the front page
- hero images of the content pages: About, election information, Privacy, intro and results
- emojis or other illustrations for any page, statement or category
- colours, such as those of text, background, links and buttons
- the font used in the application

In addition any text shown in the application can be changed.

The main logo is the publisher logo of the project's app customization; without one, the OpenVAA logo is shown. On a deployment that has its own repository, the developers can supply the colours and the font under the `instance/` directory, in `instance/staticSettings.json`. The build checks the format of each colour and warns, without failing, about each text colour below the WCAG 2.1 AA contrast ratio of 4.5:1 against the colour it is drawn on; the deployment must still make each text colour meet 4.5:1 against its colour in both the light and the dark theme. The developers' details are in [Static settings](/developers-guide/configuration/static-settings#instance-overlay).

Furthermore, the application’s source code can be modified to make any edits not listed above.
