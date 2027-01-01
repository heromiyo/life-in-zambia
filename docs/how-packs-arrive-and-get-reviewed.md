# How a pack arrives, and who says yes

Status on 2 January 2027: the format, the checker and the "Add to the game" page are open to everyone. The page ends at this repository's own forms. The other ways of sending below are not built or not switched on yet.

## How it arrives

| Who | How they make it | How they send it | Switched on? |
|---|---|---|---|
| A teacher with only a phone | The "Add to the game" page (`add.html`): answer a few questions, watch the picture, play it | The page opens the "Add your story" form on GitHub with the words filled in, and they press GitHub's button. Without an account, they save one file and somebody they trust sends it | Yes |
| Gogo's grandchild | The same page, in the same few questions | The same | The same |
| Somebody using an AI | Press "Copy the guide for my AI", tell the AI the story, paste the answer back on the page | The same | The same |
| A speaker of a Zambian language | The same page, one line of the game at a time, or `words.txt` | The same, and a half-finished pack is welcome | The same |
| A 3D artist | `model.glb` in a pack folder, seen at `?character=` or `?prop=` | A pull request, or the files added to a GitHub form | Yes |
| A programmer | `node tools/new-pack.js`, then `node tools/check-packs.js` | A pull request | Yes |

The page asks for no name, number or sign-in, and what somebody writes stays on their own phone until they send it. A pack carries a `credit:` line, which can be any name they like, or Anonymous.

## Opening the door, one step at a time

1. **GitHub form.** Put the public repository's name in `github` in `play/settings/contribute.json`, and the page shows a button that opens a form with the pack already in it. Nothing is sent until the person presses GitHub's own button, and the page says first that everything there is public. Words too long for the form, pictures and sounds go in one `.zip` file that the page saves and the person drops on the form. Costs nothing. The sender needs a free GitHub account, and their username is public.
2. **One email address, for people without GitHub.** Put it in `email` in the same file. The phone's own mail app opens with the pack inside. The address is public, and the person's own email address reaches whoever reads that inbox. So use a shared address made for this, pass on only the pack, and delete the mail once the pack is in or turned down.
3. **A sending box with no account and no address kept.** Later, when there is too much for an inbox. `server/` already holds a tested queue and review pages for stories, and it would learn packs. It needs hosting, somebody to look after it, and protection from floods of junk.
4. **Sending straight from ChatGPT, Claude or another AI.** The same server has the connection AIs use (MCP). It opens after step 3, because it fills the same queue.

WhatsApp is how most people will want to send. A number would show the team who each sender is, so it waits until somebody decides how those numbers are looked after.

## What happens to a pack

1. **The checker reads it.** It looks for missing files, files too heavy for a cheap phone, code or links hidden in a file, a history line with fewer than two sources, a real person given words, campaigning, phone numbers, and unkind words. It says what to fix in plain English. A person never has to do this part.
2. **Everybody can read it.** Where it came by mail or message, a maintainer opens it with `node tools/new-pack.js --from message.txt` (or unzips the file into `play/packs/`) and puts it up as a pull request, so the public review happens in one place. At least three days, or seven for history.
3. **Somebody checks the facts.** They open both sources for each fact and say so on the pull request. They can't be the person who wrote it.
4. **The right people say yes.**

| What it is | Who has to say yes |
|---|---|
| A made-up daily story, a made-up person, a place, a thing, a sound | One maintainer |
| A story about a true day | One maintainer, and one fact checker who read the sources |
| Anything near politics, a loss, or a living person | The same two, and a second reader who would look at it from the other side |
| A language | One maintainer, and a second speaker who reads every line. Only then does `checked-by-speaker:` become `yes` |
| A 3D model | One maintainer, who has looked at it on a cheap phone |

5. **It goes in, or it gets a reason.** "No" always comes with the one thing to change. A pack that goes in is listed by itself, and the sender's credit shows in the game.

Changing who can say yes, or the rules in [content-rules.md](content-rules.md), is for the owner.

## Reading a pack: the two-minute list

- Play it: `?pack=its-id`. Could a child in Shangombo follow it from the picture alone?
- Does anyone real say words they never said?
- Does it lean to one side, or tell people what to do?
- Could a neighbour recognise a private person in it?
- Is it their own work, and is every source a page you can open?
- Does the language sound like home? If you don't speak it, ask somebody who does.

## Taking a pack out

Delete its folder and run `node tools/check-packs.js --write`. The game plays on without it, and so does a saved life that was in the middle of it.
