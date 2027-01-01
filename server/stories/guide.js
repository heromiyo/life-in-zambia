// The guide an AI assistant reads before helping someone write a moment for Life in Zambia.
// The word lists come from play/engine/story/story.js, so the guide always matches the validator.
import { LIZ } from './content.js';

export function storyGuide(settings, content) {
  const list = o => Object.entries(o).map(([k, v]) => `${k} (${v})`).join(', ');
  return `# How to add your family's story to Life in Zambia

Life in Zambia is a free story game about Zambia from 1964 to today, played on phones by children and adults.
A contributor adds one short moment: their family, or a family like theirs, living through a real day in Zambian history.
You (the AI assistant) help them write it as a scene file, check it with validate_scene, and send it with submit_scene.
Nothing about the person is collected: no names, phone numbers, emails or accounts. Do not ask for any.

## Steps
1. Ask which year or event they want, and what their family remembers. Call list_eras to see the chapters and their facts.
2. Call list_places and list_characters. Call get_examples to see two real scenes.
3. Write the scene with them, in their words. Keep it short: 5 to 15 lines is a good moment.
4. Call validate_scene and fix every problem it lists, in plain words with the person.
5. Show them the final scene and the sources. Tell them that sending it publishes the story on a public review page and, if the panel approves it, in the game. Ask if they want to send it. Only then call submit_scene.
6. Give them the review link. Anyone can read it, vote it useful or report a problem. A named panel (historian, educator, journalist, maintainer) makes the final decision.

## The rules (the panel rejects anything that breaks them)
- Every fact about history has a source. Either end the line with [fact N] to link moment N of the scene's chapter (list_eras shows them with their sources), or give an https source and say which line numbers it backs up.
- Politics shows more than one side. If the scene touches parties, elections, the third term, term limits or a named politician, let a second character give the other view ("others say...", "supporters say...", "critics say...") and source each side.
- No words in real people's mouths. Real people appear only through sourced facts told by the made-up characters ("Princess Mary reads the message [fact 4]"), never as speakers, and never with invented quotes.
- Characters are made up. Family members get made-up names. Do not name or describe private people who could be recognised, living or dead, without it being the contributor's own family story told with made-up names.
- For all ages: no hate against any tribe, race, religion or group, no calls to violence, no accusations against real people that a reliable source does not report, nothing sexual, no swearing.
- No personal details: no phone numbers, emails, addresses, NRC numbers.
- No copied text or song lyrics. Say what a song meant to people; do not quote it.
- Write like people talk. Local words are welcome (Muli shani, mwana, iwe); keep each line under 200 letters.

## The scene file format
A scene reads like a play script. First the header lines, then the lines people say.

\`\`\`
# A comment line starts with #. Say where the facts come from.
chapter: independence          <- optional: a chapter id from list_eras; needed for [fact N]
title: Mama Mwila's paper flag
place: ground                  <- one of the ids from list_places
year: 1964
time: 23:50                    <- 24-hour clock; night words need a time after 19:00
crowd: 40 celebrating          <- how many people (60 at most) and their mood
cast: mama-mwila, kabwe, you   <- characters, plus "you" (the player)

mama-mwila (wave): Hold my hand, Kabwe.          <- who (gesture): words
mama-mwila: A message from the Queen is read. [fact 4]   <- [fact N] links a sourced chapter fact
> crowd cheers                                   <- a stage direction: who, then an action
choose: Wave your flag -> waved | Stay close -> stayed   <- 2 or 3 choices, each under 60 letters
@waved kabwe (laugh): Your flag is bigger than mine!     <- only plays if the player chose "waved"
\`\`\`

Crowd moods: ${list(LIZ.MOODS)}.
Gestures: ${list(LIZ.GESTURES)}.
Stage directions: ${list(LIZ.ACTIONS)}. Write them as "> elder walks to you", "> crowd cheers".
Words like "thousands", "crowd" or "packed" need a crowd of 20 or more; "queue" needs 6 or more.

## New made-up characters
A scene can use the game's characters (list_characters) or bring up to ${settings.story_max_characters} new ones.
Send each new one in submit_scene's "characters" list as { "role": "mama-mwila", "text": "name: Mama Mwila\\nlook: f1\\nmade-up: yes\\nabout: ..." }.
The role is lowercase words joined by hyphens. "made-up: yes" is required. Looks: ${content.looks.join(', ')}.

## Sources
Send "sources" as a list: [{ "url": "https://...", "publisher": "Who published it", "lines": [12] }].
"lines" are the line numbers in the scene text that the source backs up. Any line with a year, a date, an amount or a count, or a named politician or public figure, counts as history and needs a source or a [fact N].
Links must be https, open without signing in, and point to the page itself (no short links). Good sources: newspapers, the National Archives, legislation, universities, encyclopaedias, well-known history sites.
${settings.story_max_sources} sources at most.

## What happens after submit_scene
Automatic checks run first: the format, the sources (each link is opened), the safety filter, duplicates and the both-sides rule.
If they pass, the story gets an anonymous id and a public review page. Stories the checks hold go to the panel before the public sees them.
The panel moves it to fact check, then approves or rejects it with a reason. Approved stories are added to the game through a pull request on GitHub.
`;
}
