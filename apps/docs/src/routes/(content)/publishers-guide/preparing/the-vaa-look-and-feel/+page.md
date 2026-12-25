# What should the VAA look and feel like?

You can customize the look and the text content of the VAA to your liking.

On the visual side this includes:

- main logo
- front page banner image
- partner logos on the front page and the sign-in pages
- hero images of the content pages: About, election information, Privacy, intro and results
- emojis or other illustrations for any page, statement or category
- colours, such as those of text, background, links and buttons
- the font used in the application

In addition any text shown in the application can be changed.

You set the colours, the font, the logo and the images yourself on the Admin App's Branding page; see [Branding](/publishers-guide/app-settings#branding).

On a deployment that has its own repository, the developers can supply the default colours and font in `instance/staticSettings.json`. They apply to every project of the deployment, and what you save on the Branding page overrides them for your project. The logo has no such default: without a logo of its own a project shows the OpenVAA logo. Both the Branding page and the build refuse colours whose text would be hard to read, in the light and the dark theme. The developers' details are in [Static settings](/developers-guide/configuration/static-settings#instance-overlay).

Furthermore, the application’s source code can be modified to make any edits not listed above.
