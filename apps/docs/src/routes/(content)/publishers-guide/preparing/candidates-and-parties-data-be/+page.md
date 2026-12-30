# How should candidates’ and parties’ data be collected?

The complexity of collecting data for your VAA will depend greatly on whether it will be based on parties or candidates – and how many of these will there be.

For each, you will need to collect:

- their basic information such as name
- possibly a candidate portrait or party logo
- their answers to the statements with possible accompanying free-form explanations
- which election and which constituency they’re standing in
- for candidates, the party nominating them
- for parties, the possible electoral alliance they belong to (in each constituency)
- their possible election number or symbol

A portrait or logo that candidates or parties upload themselves must be an image (JPEG, PNG, WebP, GIF or AVIF) of at most 20 MB. The same limit applies to an image they upload as an answer to a question. An image question can set a lower limit in bytes, `maxUploadBytes` in the question's custom data, never a higher one: a value above 20 MB (20,971,520 bytes) is refused.

Candidates and parties can enter the election and the constituency they stand in themselves in the Contestant App, together with the party or the alliance they stand under and their election symbol. A candidate or a party can stand in several constituencies of the same election, one nomination for each constituency, but it cannot be nominated twice in the same constituency under the same party or alliance. In the application a user adds one constituency in each election for now; you, as the administrator, add any further constituencies when you import your data, and the application keeps them as they are. The user can edit the election symbol and the party or alliance of each nomination in the application, and each change must be confirmed by an administrator before voters see it. Any such edit sets that nomination back to unconfirmed, so a nomination voters could already see is hidden from them until an administrator confirms it again.

If there is only a small number of parties, you may be able to collect these data manually with online forms or by sending spreadsheets to fill.

In candidate-based settings, this is, however, seldom feasible and you will need to enable the platform’s candidate application so that they can enter their data themselves.

## How should candidates register for the VAA?

For candidate registration, there are two options.

### 1. Email-based registration

This is the simpler choice, but you will need to collect a list of the candidates’ emails. Because the electoral authorities do not usually publish such lists at all or early enough, you will usually need to contact the parties standing in the elections to get these lists.

Once you have the lists, the candidates can be added to the VAA and each invited by their email address. An invitation is a record that says which candidate an address belongs to. Creating it sends no email: you tell the candidates that they are invited, and each of them asks for a sign-in link to their address on the Contestant App's registration or sign-in page, opens it, and sets a password before they enter their data.

In the Admin App an administrator invites candidates and parties one by one or imports them all from a spreadsheet with their parties, constituencies and email addresses. A row can ask for a registration code instead of an address; the codes are downloaded once, for the administrator to hand out. An invitation sent to an email address works only when the `email` registration mode is allowed for the candidates, and one with a registration code only when `code` is (see [App settings](/publishers-guide/app-settings)). See [Invitation](/developers-guide/contestant-app/invitation) in the Developers' Guide. Creating the invitations sends no mail: the administrator then announces them from the Contestants list, and can later remind everyone who was invited by email, signed in or not, with a mass mail. See [Setting up an election in the Admin App](/publishers-guide/data-collection/setting-up-in-the-admin-app).

### 2. Registration with bank authentication

In some cases, however, procuring the candidates lists from the parties may be hard or impossible.

With registration by bank authentication, anyone can register as a candidate, or register a party, by identifying themselves with their online banking credentials, and enter their data in the application. No list of email addresses is needed: after identifying, each person gives the email address they will use to sign in, and confirms it by a link sent to it.

A candidate's name is taken from the bank identity. Their birth date is stored apart from their other data, for [comparing the official nomination list](/developers-guide/admin-app#the-official-nomination-list) with the nominations. The personal identity code the bank sends is not read and not stored. The birth date is never published or exported, only an administrator who looks one up sees it, and it is deleted with the account. Say so in your privacy statement. Each candidate or party then states in the application which election and constituency they stand in and, for a candidate, which party nominates them. Those nominations are not shown to voters until an administrator has confirmed them, so you can check each one against the official lists before the VAA is published. An administrator can do that for all of them at once by uploading the official list in the Admin App.

The registration modes are chosen in the [app settings](/publishers-guide/app-settings), separately for candidates and parties.

The downside of using the bank-authentication method is that it will require a subscription to an authentication provider, which may cost up to a few thousands of euros. It will also require a somewhat more complex setup than the simple method.

## Where can official election lists be found?

In order to corroborate the data candidates give out – such as which party they stand for and in which constituency – it is best to rely on the official electoral lists published by the body organising the elections. And if you’re using registration with bank authentication, these will be required to confirm the nominations candidates and parties state themselves.

## How long should the application be open for candidates?

We recommend keeping the application open for candidates for at least one or 1.5 months but preferably a bit longer.

It’s usually advisable to also close it for candidates before the VAA is published to voters so that the results they receive do not change (and that you have time to moderate the answers if necessary).

## How will you offer technical support for candidates?

It is very often the case that candidates will require assistance when registering for or using the candidate application.

In our experience up to 10% or even 20% of candidates may contact support, so it’s best to have a clear plan for dealing with such requests.

A spike in such attempts will probably take place right before the deadline for candidates to submit their answers – or within a week _thereafter_ as those who missed the deadline still want to enter their information. (The application can be reopened if you so wish.)

The candidate application also has a Frequently asked questions page onto which answers to common problems can be added.
