# What data should be collected from voters’ use of the VAA?

No data are collected from voters by default, but if you wish to collect data about how they use the app, you can enable this.

Data collection is enabled in two places. The analytics provider is part of the server configuration: it sends the data either to the server's own log or to [PostHog](https://posthog.com/), and once a provider is configured the app counts page views without any identifier. Collecting more detailed usage events is [a separate app setting](/publishers-guide/app-settings#analytics).

When detailed events are collected, voters are by default shown a banner asking for permission when they start the VAA, and their detailed events are collected only if they grant it. A deployment or [a single project](/publishers-guide/app-settings#analytics) can also be set to collect without asking; whether that is permitted is for you, as the publisher, to determine.

The events go through the application's own address, so the voter's browser loads no third-party analytics script, and nothing is stored on the voter's device for analytics except their consent choice and, for a research study, the two values described below. Some content blockers block this address as well, so the counts are a lower bound; this is not worked around.

For a research study, two more tools are available. [Test conditions](/publishers-guide/app-settings#testconditions) show groups of voters the app with different settings, chosen by the link each group opens, and mark their usage events with the group's name. A `trackingId` in the link a respondent opens, such as `?trackingId=r_1042`, goes with every usage event of that browser tab, the answers included, and can be added to the survey link, so that a panel survey's answers can be joined to the respondent's use of the app. Both are kept in the browser tab until it is closed, and the privacy pages of the Voter App and the Contestant App say when either applies. The consent prompt mentions the research identifier when the tab holds one.

The font set in the deployment's static settings can be an address on another host, such as Google Fonts or a CDN. If it is, every voter's browser sends its IP address and user agent to that host on every page load, before any consent is asked. Serving it from the deployment itself, as a file under `instance/static/`, avoids this. The same holds for a font your project sets on the [Branding page](/publishers-guide/app-settings#branding) by a stylesheet address; uploading the font files there avoids it.

Before you turn analytics on, work through [the deployer's checklist](/developers-guide/configuration/analytics#the-deployers-checklist) with whoever runs your deployment. It lists, item by item, what the application collects and stores by default and where each choice is made, and leaves each determination, consent among them, to you.
