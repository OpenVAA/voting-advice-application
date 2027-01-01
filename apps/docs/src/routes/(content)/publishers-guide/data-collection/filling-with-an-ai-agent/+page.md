# Filling a project with an AI agent

An AI agent, such as Claude or ChatGPT, can do the typing for you: turn a list of candidates into the right form, write the constituencies out, or draft and translate the questions. The agent writes a file, and you import it in the Admin App. You see every change before it is saved, and the agent never touches the application itself. Some services also let an AI app work in the project directly: see [Let a program work in the project](#let-a-program-work-in-the-project).

You need an account that administers the project or edits its content, and an agent that can read and write files.

## How to do it

1. Set the project up first with **Set up the project** on the Admin App's home page, so that the languages and the elections are in place. See [Setting up an election in the Admin App](/publishers-guide/data-collection/setting-up-in-the-admin-app).
2. Open **Whole project** and choose **Export**. Choose JSON if only the agent will work on the file, and Excel if you want to go on with it yourself. Untick the answers if the agent does not need them.
3. Give the agent the exported file, your own material, and the instructions below.
4. On the same page, choose **Import** and the agent's file. Go through the preview. If there are errors, copy them to the agent and ask for a corrected file. Nothing is saved while there are errors.
5. Review the content in the Admin App. New questions and categories are drafts until you publish them. If the agent also has the candidates' answers, publish the questions first, then export again and let it write the answers into a second file.

```text
Help me fill an OpenVAA project. First read and follow
https://openvaa.org/agents/openvaa-project.instructions.md
The attached file is the project's export. Write a file that I can import,
and tell me what you assumed and what is missing.

The project's languages: …
What I need: …
```

If the agent cannot open web pages, download these files and attach them:

- <a href="/agents/openvaa-project.instructions.md" download>The instructions</a>
- <a href="/agents/openvaa-project.schema.json" download>The description of the file's format</a>
- <a href="/agents/openvaa-project.example.json" download>An example project</a>

## What to check yourself

- **Facts:** names, parties, constituencies and election numbers against your source. An agent can misread a list or fill a gap with a guess.
- **Questions:** that each is neutral, about one thing and understandable in every language. Have a native reader check the translations.
- **Answers:** that each comes from the candidate or party. An agent must not deduce them.
- **Confirmed nominations:** let the agent mark someone as confirmed only from an official list. Voters see those who are confirmed.

## Let a program work in the project

Some services that run OpenVAA let you connect a program, such as an AI app, to the Admin App. It then reads the project and changes it for you, without files going back and forth. Whoever runs the service can tell you whether it offers this and which address to give to the program.

You need an account that administers the project. Start in the program: it takes you to the Admin App, which asks whether to let it act for you. Allow it only if you started this yourself and trust the program. You choose:

- **The projects it may use.** Choose only those it needs.
- **What it may do:** only read, or read and change. Reading is enough for questions about the project and for checking its content.

A program changes a project in two steps. It first gets a preview of what the change would do, and only then can it make that change. Read the preview in the program before you accept the change there.

A program cannot:

- change or remove an answer that a candidate or party has given to an opinion question, though it can add one that is missing
- change what an answered question asks; it can give the question a new wording that means the same
- publish an argument, a background section or an explanation of a term that it adds to a question or rewords; the text waits as a draft, which no voter can see, until you approve it below the list on the **Questions** page, and voters then see a note that it was written with AI. You approve or discard one list of a question in one language at a time, and the approved texts are added after the ones that list shows when you approve; nothing it shows is replaced, and a text removed in the meantime stays removed
- invite people or send mail
- open the application to voters or close it.

Check its work [as you would check a file's](#what-to-check-yourself). To end its access, open **Connected programs** in the Admin App and remove it. To change what it may do, remove it and connect it again.

If you allowed a program after signing in without [the six-digit code](/publishers-guide/data-collection/setting-up-in-the-admin-app#two-step-sign-in), it stops working when the service asks administrators for the code. Sign in with the code, remove the program and connect it again.

## Personal data

A list of candidates with email addresses is personal data, and so are candidates' answers about their politics. Before you give them to an agent, check that your organization has an agreement with its provider that allows it. Leave out what the agent does not need. You can add the email addresses to its file yourself.

The same goes for a connected program: what it reads, candidates' names and answers included, goes to the service behind it. It also learns your own email address, but not the addresses of the candidates' accounts.

## Do not connect the agent to the database

If you run OpenVAA on your own Supabase project, an agent can be connected to the database with the Supabase MCP server. Do not let it write there. It would act as the owner of the database, past the access rules and the checks that an import makes, and nobody would see the changes before voters do.

For looking things up, connect it to the one project only, and read-only:

```text
https://mcp.supabase.com/mcp?project_ref=<project-ref>&read_only=true&features=database,docs
```

Even then the agent can read everything in the database, the candidates' accounts and personal details included. The exported file is the safer choice.
