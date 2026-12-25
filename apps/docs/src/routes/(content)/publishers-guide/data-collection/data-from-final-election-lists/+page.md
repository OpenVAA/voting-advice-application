# Data from final election lists

After the election lists have been confirmed, you will need to corroborate that the data received from the candidates and parties is accurate.

In addition, some data will only be available at this time, such as:

- [ ] The election numbers or symbols
- [ ] Electoral alliances between parties in each constituency
- [ ] The party or constituency association nominating each candidate in each constituency

If you haven’t asked parties to provide their data beforehand, you may also add at this point logos, brand colors and standard abbreviations to the parties’ data. A party that edits its own profile in the Contestant App can change its color there. It then sets one color, and the color for the dark theme is derived from it, so a dark-theme color you stored for the party is replaced.

## Reviewing parties and nominations in the Admin App

The Admin App's **Pending tasks** page collects what the candidates and parties entered that waits for you, oldest first:

- **Requested parties and alliances.** When a candidate cannot find their party in the Contestant App, they type its name. Every candidate who typed the same name for the same election (ignoring capitals and extra spaces) is listed on one row, such as "Uusi Puolue · Eduskuntavaalit 2027 · 7 candidates", with each candidate's constituency. A party asking for an alliance is listed the same way.
- **Unconfirmed parties.** A party a candidate added for their own nomination, which you have not yet accepted.
- **Unconfirmed nominations.** Nominations that are ready to be checked against the final election lists.
- **Name changes.** Requests from confirmed candidates and parties to change their names.

You can filter the list by kind and by election, and search it by name.

### Deciding a requested party

Open the row's **Resolve…** to decide for all of its candidates, or untick those you want to leave for later:

- **Link** the candidates to a party that is already in the VAA, for example when they misspelled its name.
- **Create** the party from the requested name. You see the same fields a party sees on its own profile, with the requested name filled in, so you can correct it and add a short name, a colour and a logo. The party is created as confirmed.
- **Reject** the request, optionally with a reason. The candidate is then left without a party. Where an election requires every candidate to stand for a party, rejecting is not possible: link the candidates to a party instead.

The row also tells you what **Accept** would do: link the candidates to the one party with that name, or create the party when there is none. When several parties share the name, choose the one in the dialog.

A party a candidate added can be **confirmed**, **merged** into another party (its candidates move under that party and the added one is removed) or **removed** (its candidates are left without a party).

You can tick several rows, or all rows on a page, and accept or reject them together. Before anything is done, you are told how many rows each action applies to and which rows are left out and why. A rejection can carry one reason for all of the rows. Afterwards a report lists what happened to each row.

### Telling the candidates

A candidate whose request was linked, created or rejected, or whose party was removed, sees a note on their nominations in the Contestant App, with your reason if you gave one, until they dismiss it. They are also sent a short email in their own language, or in the project's default language when a party it names has no name in theirs. Confirming or merging a party sends nothing.

### Confirming nominations against the final lists

When the election authority has published its list as a file, an administrator can upload it on the **Official nomination list** page of the Admin App, which compares it with the nominations and confirms, corrects or adds them in groups. See [step 7 of Setting up an election in the Admin App](/publishers-guide/data-collection/setting-up-in-the-admin-app#7-confirm-the-nominations-from-the-official-list).

Deciding a request does not confirm the nomination: confirming is a separate step, taken once you have checked the nomination against the final election lists. Confirm nominations from the unconfirmed nominations in Pending tasks, one at a time or several together, or on a candidate's or party's page in the Admin App, whose **Nominations** panel lists each nomination with its election, constituency, party, election number or symbol and whether it is confirmed. There you can also correct the election number or symbol, confirm or unconfirm a single nomination, or confirm all of them at once, and open the candidate's own nomination editor to change anything else. A nomination that still waits for a requested party to be decided cannot be confirmed.

A candidate's nomination can be confirmed only when the party they are nominated under is confirmed too, both the party itself and its own nomination in the constituency. The same holds for a faction or an alliance above them. When you confirm a candidate first, you are offered to confirm the party at the same time. If you remove the confirmation of a party or of its nomination, its candidates' nominations lose theirs, and you are told how many before you go on. They have to be confirmed again afterwards.

If a candidate changes a confirmed nomination themselves, it becomes unconfirmed again and returns to Pending tasks. A party cannot change its nomination once candidates have been confirmed under it, and has to ask you. Your own corrections keep it confirmed. If a candidate is editing their nominations while you change them, their save is refused and they see your version, so neither of you overwrites the other.

### Name changes

Once a candidate or party is confirmed, they can no longer edit their names themselves. Instead they can request a change from their profile, and the request appears in Pending tasks with the current and the requested names. **Approve** it to change the names, or **Reject** it, optionally with a reason. The candidate sees the decision on their profile and is sent an email about it.

### Who can decide

Only administrators can decide requests and confirm nominations: an administrator of this VAA's project, of the account the project belongs to, or of the whole installation. A project editor sees Pending tasks and the Nominations panel but cannot change anything there.
