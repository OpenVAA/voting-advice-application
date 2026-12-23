# User support

During the time the candidate application is open, you will probably receive a number of requests for support.

As described earlier, it’s best to have a plan for or preferably a dedicated person responding to these requests.

With voters, there’s less need for such support but you’d be well advised to monitor the feedback sent by users to find out if they’re having any issues with the VAA.

## Support requests sent from the apps

Voters, candidates and administrators can ask for help from inside the apps: from the Voter App's menu, the Contestant App's Help page and its sign-in and error screens, the Admin App's sign-in screens and the error page. The request is stored for the project and answered with a short reference the sender can quote. Your administrators and editors read the requests on the Admin App's Support page, mark them resolved or as spam, and delete them. Who is mailed about a new request is set as described in [Application settings § `admin`](/publishers-guide/app-settings#admin). If sending fails, the sender can copy the message or email it to the project's published contact address instead.

A support request stores:

- the message, at most 4,000 characters, and the category the sender chose;
- the reply address the sender typed, if any, and whether it is the sender's own confirmed account address;
- the sender's account, if they were signed in, and, in the Contestant App, the candidate or party they were editing;
- the details the form lists before sending: which app, the page (its route, never its full address), the language, the application's version, the screen size, the time, the elections and constituencies the sender had chosen, an error page's status, which screen the form was opened from, the last few errors the application had reported, and whether the sender was signed in and had set a password;
- the browser's identification.

The request never holds the voter's answers or matches, the page's full address or a network address. To limit how many requests one sender can file, the sender's network address is stored apart from the request for at least ten minutes, and is deleted when a later request arrives from someone else. A sender who files too many requests in a short time is asked to try again later.

**Who reads it.** The project's administrators and editors, on the Support page; the notice mailed for a new request goes to the recipients described in the settings.

**How long it is kept.** An open request is kept until it is resolved. The message, the reply address, the browser's identification, the details, the resolution note your team wrote and the links to the sender's account and to the candidate or party of a request resolved or marked as spam are erased once 180 days have passed since it was resolved, the next time a support request is filed in any project of the deployment, or when the deployment's operator runs the erasure. After the election, when few requests arrive, ask the operator to run it. The request's reference, category, status and times remain, with whether the reply address had been verified and who resolved it. The resolution note is free text of up to 2,000 characters, so write no personal details in it. Deleting a request on the Support page removes it at once, and deleting the project removes all of its requests. A copy mailed to an administrator or to the contact address, which carries the message and the reply address, is not erased with the request, so whoever received one should delete it themselves. The apps' privacy pages tell voters and candidates that the personal details are erased 180 days after the request was resolved, so have the erasure run on time.

The developer you’re working with should also keep an eye on the application logs and performance.

The operator's procedure for the candidate application period, including the Admin App tools support uses and how errors are read, is on the [Contestant App launch](/developers-guide/deployment/contestant-app-launch#incident-errors-and-support) page.
