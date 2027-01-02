# How to add your story to Life in Zambia with your AI

Life in Zambia is a free game about Zambia's story from 1964 to today. You can add your family's moment to it: the night your grandmother saw the flag go up, the day the mealie meal queues stretched round the block, the afternoon Chipolopolo won in Libreville.

You do not need to know how to code. You talk to the AI assistant you already use, such as ChatGPT or Claude, and it helps you write the moment, checks it, and sends it for review. Nothing about you is collected: no name, no phone number, no email, no account with the game.

Every story is checked before it goes into the game: first by automatic checks, then by the public, then by a review panel of a historian, an educator, a journalist and a maintainer. The rules are in [content-rules.md](content-rules.md).

**There is a shorter way that needs no connection.** Open the game's "Add to the game" page, press "Copy the guide for my AI", and paste it into ChatGPT, Claude or any other assistant. Tell it your story, then paste its answer back on the page to see it, check it and play it. The steps below are for when the story server is switched on.

## What you need

- A phone or computer with an AI assistant that can connect to outside tools. These connections are called "connectors", "apps" or "MCP servers". ChatGPT, Claude and several other assistants can do this, though it may depend on your plan.
- The Life in Zambia story server address. **It will be published on lifeinzambia.com at launch.** Until then the server is not switched on.
- A family memory, and about 15 minutes.

## Step 1. Connect your AI to the story server

You do this once. The exact menu names change from time to time, so look for the words below.

**ChatGPT.** Open Settings and look for **Connectors** or **Apps**. Adding a server of your own may be under an advanced option, sometimes called developer mode, and may only be offered on some plans. Choose to add or create a connector, give it the name "Life in Zambia", paste the server address, and save. No sign-in is needed, so choose no authentication if it asks.

**Claude.** Open Settings and look for **Connectors**. Choose **Add custom connector**, give it the name "Life in Zambia", paste the server address, and save. No sign-in is needed.

**Another assistant.** If it supports remote MCP servers, look in its settings for MCP, tools or connectors, and add the server address there. The server uses the standard "Streamable HTTP" connection.

When it is connected, the assistant can use eight tools from Life in Zambia: read the guide, list the eras, places and characters, show example scenes, check a scene, send a scene, and follow a submission.

## Step 2. Ask your AI to help you write a moment

Start a new chat and say something like:

> Use Life in Zambia. I want to add my family's story. My grandmother was at the stadium in Lusaka on independence night in 1964. Help me write it as a scene.

The assistant reads the game's guide first. Then it asks you about the moment: who was there, what they saw, what they said, how it felt. Answer in your own words. Tell it in any language your family speaks. The scene itself is written in plain English, because a voice reads it aloud.

Good to know:

- **Use made-up names** for your family members. The game shows them as made-up characters.
- **Do not give your own name, phone number or address.** The assistant has been told not to ask for them.
- **Real public figures do not speak.** A president or politician appears only through a fact the characters tell, with a source.
- **Politics needs both sides.** If your moment touches parties, elections or term limits, let another character give the other view.

## Step 3. Let your AI check it

The assistant writes the moment as a short script, then checks it with the game's own checker. If something is wrong, the checker says what, in plain English, for example:

> Line 8: the words say it is night, but "time:" is 14:00. Set a time after 19:00, or change the words.

The assistant fixes it with you. It also checks that every line about history (a date, a number, a real public figure) has a source: either one of the game's own checked facts, or a link you or the assistant found.

## Step 4. Read it, then send it

The assistant shows you the finished scene and its sources. Read it. Change anything that does not sound like your family. When you are happy, tell it to send it.

Sending it means your story is published on a public review page, and, if the panel approves it, in the game. Send it only if you are happy for everyone to read it.

The assistant then gives you a **submission number** and a **link to your story's review page**. Keep the link. The number is random and has nothing to do with you.

If the automatic checks find a problem (a broken link, a missing source, something that breaks the rules), the story is not sent and nothing is kept. The assistant tells you what to fix, and you can try again.

## Step 5. Follow it on the public review page

Open the link. Anyone can read your story there, vote it useful, or report a problem. Share it with your family and friends. Then the panel:

1. checks every fact and source,
2. approves it, or turns it down with a reason you can read,
3. and an approved story is added to the game.

You can also ask your assistant "What is happening with my Life in Zambia story?" and give it the submission number.

If the panel turns it down, read the reason, fix the story with your assistant, and send it again.

## No AI? Use the form on GitHub

You can add a story without an AI assistant:

1. Open the game's page on GitHub (the link will be on lifeinzambia.com at launch). You need a free GitHub account.
2. Go to **Issues**, choose **New issue**, and pick **Add your story**.
3. Fill in the form: the era, the place, what happened, who is in it (with made-up names), and your sources.
4. Send it. A volunteer turns your words into a scene and sends it through the same automatic checks and public review as every other story. The link to its review page is posted on your issue.

Everything on GitHub is public, and GitHub shows your username next to what you write. If you do not want your real name shown, choose a username that is not your name. Never put your phone number, email or address in the form.

## Questions

**Does it cost anything?** No. The game is free, and adding a story is free. Your AI assistant's own plan is between you and that company.

**Does the game keep my details?** No. The story server does not collect your name, phone number, email, account or IP address. Your AI assistant keeps its own chat history, under its own settings.

**Can I add a story about my own town?** Yes. Pick the closest place on the game's street and say in the story where your family really was.

**Can I write about a sad or hard time?** Yes. Zambia's story has hard chapters too. Tell it honestly, and keep it right for children.

## For volunteers: turning a GitHub form into a scene

When someone sends the "Add your story" form, a volunteer writes it up as a scene with their own AI assistant connected to the story server, keeping the contributor's words and made-up names. Ask the assistant to send it with `submit_scene` and the issue number as `github_issue`. It goes through the same checks and review, and the pull request closes the issue when it is merged. Post the review link on the issue.
