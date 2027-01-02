# Setting up an election in the Admin App

This page takes you through the whole work in the Admin App, from an empty project to nominations confirmed against the official list. Everything is done in the browser, and every list can also be filled from a spreadsheet.

You need an account that administers the project. An editor of the project can do most of the steps, but only an administrator can choose the project's languages, confirm nominations and open the application to voters.

<figure>
<img src="/images/guides/admin-home.png"
 alt="The Admin App's home page, the button Getting started and cards of links under headings such as Contestant support, Contestants, Configuration and Content" class="w-full"/>
<figcaption>The home page lists every page, by group. The same links are in the menu.</figcaption>
</figure>

## Signing in

Sign in with your email address and your password, or with the link the service mails you. The Admin App then asks most administrators for a second step: see [Two-step sign-in](#two-step-sign-in).

## Two-step sign-in

After you sign in, the Admin App asks for a six-digit code from an authenticator app on your phone, such as Google Authenticator, Microsoft Authenticator or 1Password. Until you give the code, you can open no project and create none.

- **Who is asked.** Every administrator, unless whoever runs the service has chosen to ask only its own staff. If you have set two-step sign-in up yourself, you are asked in either case. Candidates and parties are asked only if the project or whoever runs the service has chosen so: see [`access.contestantSecondFactor`](/publishers-guide/app-settings#access).
- **Setting it up.** The first time you are asked, the Admin App shows a QR code: add an account in the authenticator app by scanning it, and enter the code the app then shows. From then on you only enter the code. If the service does not ask you, you can still set it up in the **Two-step sign-in** section of **Your settings**, which is in the menu.
- **Turning it off.** The **Two-step sign-in** section of **Your settings** shows whether it is on for your account. Where the service does not ask you for the code, you can turn it off there. Where it does, two-step sign-in stays on: the section says so and offers **Set up a new authenticator** in place of **Turn off two-step sign-in**, which removes the old authenticator app and asks you at once to set up a new one.
- **Connected programs.** A program you [connected](/publishers-guide/data-collection/filling-with-an-ai-agent#let-a-program-work-in-the-project) before you had two-step sign-in stops working once you are asked for the code. Remove it on the **Connected programs** page and connect it again.
- **A lost phone.** There are no recovery codes. Ask whoever runs the service to reset two-step sign-in for your account; you then set it up again the next time you sign in. For a candidate or a party, a project administrator can remove the lost second step on the candidate's or party's page in the Admin App. If the same account is used in several projects, an administrator of any of them can do it, and the change applies in all of them. The account's owner is told by email.

In **Your settings** you can also change your email address and password and delete your account. Deleting it removes your rights in every project, but what you have made in the projects stays. If you are the only administrator of a project or an account, add another one first.

## Getting started

**Getting started**, the main button of the home page, lists the steps from an empty project to an open one and ticks those that are done. In a new project the button says **Set up the project**. The steps are:

1. Choose the languages
2. Add the elections
3. Arrange the constituencies
4. Who answers the questions
5. Add the constituencies
6. Write the questions
7. Add the parties and candidates
8. Collect the answers
9. Check the texts and the look
10. Try the apps
11. Open to voters

**The first three steps** are the setup. An administrator of the project answers them on the list itself, one after the other, and each is saved on its own with **Save and continue**. They do most of steps 1 and 2 below for you: the languages, the elections with who is nominated in each, and the constituency groups. Until all three are saved, only **Settings** and **Whole project** are open among the other pages on the home page. You can change the answers in the same place until the project has question categories, candidates, parties, alliances or factions, or an election or constituency group that you added yourself. After that, change them on their own pages, which the list links to.

**Who answers the questions** is answered on the list too, once the elections are saved, and also later, when the project has content of its own. Choose candidates, parties or both, of those your elections nominate, and how each signs in to the Contestant App; bank sign-in is offered only where the service has it. Choose that nobody answers, and the Contestant App is closed. Choosing somebody does not open a Contestant App that is closed: the step says so and links to the settings, where you open it. If you later change the elections so that someone you chose is no longer nominated, the step is marked **Check this** and says who.

**The other steps** are done on their own pages, which the list links to, and are ticked from what the project holds. If the whole area is one constituency, there are none to add and that step is left out. Two steps only you can judge, **Check the texts and the look** and **Try the apps**: tick **Mark as completed** when you are done with them.

If you already have the whole project in a file, choose **Import a whole project** on the list instead: see [Fill the project in with Excel](#fill-the-project-in-with-excel).

The sections below go through the work in more detail.

## 1. Choose the languages and how candidates sign in

Open **Settings**. All the settings are on one page, in groups that unfold, with a search and one save.

- **Languages:** the languages the application is offered in, and the default one. Do this first, because every name and text you write from now on has a field for each language.
- **Access and registration:** whether candidates, parties or both use the Contestant App, and how they are let in: by bank sign-in, by an email invitation or by a registration code. The step **Who answers the questions** of **Getting started** changes the same choice. Choose email here if you plan to invite people by email. An import with email addresses is refused while it is off.

The application is closed to voters until you open it in step 9.

## 2. Describe the election

Add these in this order, because each refers to the one before:

1. **Constituencies**, such as the electoral districts.
2. **Constituency groups**, such as "Electoral districts". A group holds the constituencies one election uses. Two elections held in different areas have a group each.
3. **Elections**, with the election day, who is nominated and the constituency group.

If the whole country is one constituency, add that one constituency and a group for it.

<figure>
<img src="/images/guides/admin-elections.png"
 alt="The list of elections with the buttons Add, Import and Export, a search field and one election" class="w-full"/>
<figcaption>Every list has the same parts: Add, Import, Export and a search.</figcaption>
</figure>

## 3. Write the questions

Open **Questions**, which lists all the questions in one table under their categories. Add a category first, then its questions. The categories of opinion questions are used in matching, and those of information questions, such as age or occupation, are not.

A new category or question is a draft that only you see. **Publish** it when its texts are ready. The menu at the end of its row edits, publishes, duplicates, moves and deletes a question, and a category has a menu of its own. Select several questions to publish, move or delete them together. Finish the questions before you invite anyone: once there are answers, a change that alters what they mean asks for a confirmation or is refused, and a new wording asks for a confirmation too.

<figure>
<img src="/images/guides/admin-questions.png"
 alt="The table of questions, with a category of two questions first, each with its type, answer counts and status and a menu of actions" class="w-full"/>
<figcaption>The questions of a category, with how many have answered each and whether voters see it.</figcaption>
</figure>

## 4. Add the parties and candidates

**Candidates**, **Parties**, **Alliances** and **Factions** each have a list of their own. Open **Parties** and add the parties first, then open **Candidates** and add the candidates. Add alliances and factions if your election has them.

You can add a candidate with a form, which also takes the first nomination and the invitation. For more than a few, use a spreadsheet:

1. Add one candidate with the form, choose **Export** on the list and download the file. It shows the columns an import reads.
2. Fill in one row per candidate: the names, an external id of your choice that stays the same from file to file, the nomination, and an email address (or the word `code` for a registration code) under `invitation`.
3. Choose **Import**, then your file. The Admin App shows what would be added and changed. Nothing is stored before you choose **Import changes**.

<figure>
<img src="/images/guides/admin-import-preview.png"
 alt="The import dialog: three candidates to create, none to update and no errors, with the button Import changes" class="w-full"/>
<figcaption>The preview of an import. An import never deletes anything, so the same file can be corrected and imported again.</figcaption>
</figure>

A nomination that is entered in advance like this is **unconfirmed**. Voters do not see the candidate yet.

## 5. Invite the candidates

An import or a form creates the invitations but sends no mail. When you are ready:

- **Email:** on the **Candidates** list, select the candidates and choose **Announce invitations**. Each gets a mail that tells where to ask for a sign-in link.
- **Registration codes:** choose **Make registration codes** and download the file. The codes cannot be shown again, so keep the file safe and deliver the codes yourself.

On a candidate's page you can later send a password reset link or a sign-in link, or change the address, if someone cannot get in.

## 6. Remind those who have not answered

Filter the **Candidates** or the **Parties** list, for example by unanswered questions, choose all that the filters match and then **Write an email**. Write it in each language of the project. You see exactly how many people it goes to and what one of them receives before you send it. Nobody gets the same mail twice.

<figure>
<img src="/images/guides/admin-mass-mail.png"
 alt="The part Preview and send of a mass mail: the mail goes to three people, with one person's copy below" class="w-full"/>
<figcaption>The count and the preview of a mail before it is sent.</figcaption>
</figure>

## 7. Confirm the nominations from the official list

When the election authority has published the candidates, open **Official nomination list** and choose its file, CSV or XLSX, as you received it. Its first row must hold the names of the columns.

1. **Check the columns.** The Admin App suggests which column holds what. Correct the ones it got wrong.
2. **Choose what to match by.** If the list has birth dates, they are compared with what candidates' bank sign-ins gave. A list that gives each candidate's age on election day instead, as Finnish lists do, is compared the same way: choose that column as the birth date, and set the election's date first. Personal identity codes are not stored, so a column of them is left out; you can remove it from the file before uploading. Otherwise the candidates are found by name, constituency and party. Capitals, accents, the order of the names and the way dates are written make no difference.
3. **Compare.** The rows are listed in groups: those that can be confirmed, those that differ and in what, those where you have to choose the candidate, and those not here at all.
4. **Go through the groups.** Confirm or correct a whole group at once, or select rows. A match by name alone always waits for you to say that it is the right person.

<figure>
<img src="/images/guides/admin-official-list.png"
 alt="The result of a comparison: two rows for which the candidate is to be chosen, each with a suggestion and the button This person" class="w-full"/>
<figcaption>The list has the names in capitals and in another order. The Admin App suggests the candidate, and you decide.</figcaption>
</figure>

Nominations that are in the Admin App but not in the list are shown last. They are left as they are. If someone withdrew, you can remove the confirmation there.

When the authority publishes a corrected list, compare it in the same way. Rows that are already confirmed are listed as such, so only what changed needs your attention. See [Data from final election lists](/publishers-guide/data-collection/data-from-final-election-lists) for the parties and nominations that candidates add themselves.

## 8. Try the apps before you open them

Go through both applications as their users will while they are still closed. Open **Try the apps**, under **Tools**.

- **The Voter App.** **Open the Voter App** is on this page and on the home page. Administrators and editors of the project see the app while it is closed, and everybody else sees a notice. A floating **Preview mode** button reminds you of that and leads back to the Admin App.
- **Test candidates and parties.** Add several at once, so that the results look like the real ones, or a single one with as much filled in as you choose. They are invented from your own elections and questions. The public never sees them, and they are not counted as contestants.
- **The Contestant App.** Open it as any of the test candidates or parties, to see what they see and to try answering.
- **Preview links.** An administrator or editor can make a link for somebody without an account, such as a colleague. It shows the closed Voter App, with the test candidates and parties, for one, seven or thirty days. Copy the link when you make it, because it is shown only once. You can withdraw it earlier on the same page.

A plan may leave out test candidates and parties and preview links. The page then says so.

Remove the test candidates and parties when you are done, or leave them: opening the application to voters hides them.

## 9. Adjust the application and open it

- **Settings** holds what voters see and how matching works, such as how many questions a voter has to answer before the results.
- **Texts** holds every text of the application in every language. Search for the words you want to change and write your own. You can always go back to the original.
- The group **Privacy details** of **Settings** holds who is responsible for the personal data and the day the candidates' accounts are deleted. Fill it in before you open the application: the privacy pages show it. See [`privacy`](/publishers-guide/app-settings#privacy).

When you have walked through the application yourself as a voter, as described in [step 8](#8-try-the-apps-before-you-open-them), and all is ready, open **Settings**, unfold **Project** and tick **Open to voters**. Only candidates who are confirmed, and whose nomination is, are in the results.

## If your project has a plan

Whoever runs the service can give a project a plan, which sets limits and names the features it may use. A project without a plan has no limits and every feature. The Admin App tells you when a setting or a limit concerns you.

- **Candidates and parties.** When their number is reached, no more can be added, and none can register. Those already there stay and can be edited. Parties count only when they use the Contestant App.
- **Visits.** One browser that opens the questions or results is one visit, until it is closed. The visits never close the application before your elections are over: visits past the number are counted and let in. After the elections, once the number is used up, new visitors see a page saying that the application is full instead of the questions and results.
- **The days of the voter app** are counted from the first time you open it to voters. When they are over, voters see the page of a closed application.
- **The days of candidates and parties** are counted from the first one who gets access. When they are over, they can read what they have written but not change it.
- **Emails to many people.** An email that does not fit in what is left of the day's number is not sent. Sign-in links and other single emails always are.
- **Trying the apps.** Test candidates and parties and preview links need the plan to include them. The page says so when it does not.

The end of its days does not close the voter app on an election day or the day after it, and a plan can keep it open for a number of days before the election too. A setting that belongs to a feature outside the plan is kept but has no effect.

## Fill the project in with Excel

Instead of going through the steps page by page, you can write everything into one Excel workbook. It suits long lists and work shared with colleagues.

1. Set the project up first, so that the workbook has the right languages, elections and columns.
2. Open **Whole project** and choose **Export** with the format Excel. The workbook has a sheet for each kind of content, holding what the project already has, and a first sheet, `guide`, that explains the rest.
3. Fill in the sheets. Cells with a fixed set of values, and cells that refer to a row of another sheet, have a drop-down list. A value that does not fit is refused or warned of at once, and a cell that is still missing something is coloured. Values that are pasted in are not checked until the import. On the sheet `constituencies`, choose the group of each constituency; for several groups, write their ids separated by commas. If parties or candidates can stand in several elections, their sheets have a numbered set of nomination columns for each, `nominations.1`, `nominations.2` and so on. Leave the sets a row does not need empty.
4. Import the file on the same page. You see every change first. An error names its sheet, row and column, and nothing is saved until all of them are fixed.
5. Once the questions are published, export the workbook again to get columns for the answers on the sheets of candidates and parties, and fill in or correct the answers there. Each sheet has the questions that its candidates or parties can answer, except those answered with an image.

A new question or category stays a draft unless its `draft` cell says `FALSE`. Under **Columns** you can take all sheets and columns, also those that are rarely used.

An AI agent can fill in the file for you, or on some services work in the project directly: see [Filling a project with an AI agent](/publishers-guide/data-collection/filling-with-an-ai-agent).

## Keep a copy

**Whole project** downloads the project's content in one file, as a workbook or as JSON, which keeps everything exactly: the electoral structure, the questions, the parties and candidates, the nominations and, unless you untick them, the answers. Download one before large changes, and import it into a new project to start from the same content. Settings, reworded texts, images and accounts are not in the file.
