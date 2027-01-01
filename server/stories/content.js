// Reads the game's own content files and checks a new scene with the same validator as tools/check-content.js.
//
// Why read from the static assets and not a bundle: the worker already serves the game's files through its
// ASSETS binding, so this reads exactly what players see, with no build step that could fall out of date.
// The validator itself (play/engine/story/story.js) is code, so it is bundled by wrangler at deploy time.
// Static assets cannot list a folder, so existing characters are found from the "cast:" lines of the listed scenes.
import LIZmod from '../../play/engine/story/story.js';

export const LIZ = LIZmod && LIZmod.parseScene ? LIZmod : globalThis.LIZ;

let cache = null;

async function getText(env, path) {
  const res = await env.ASSETS.fetch(new Request(new URL(path, 'https://assets.invalid/')));
  const type = res.headers.get('content-type') || '';
  const text = await res.text();
  // The assets are served as a single-page app, so a missing file can come back as index.html with a 200.
  if (!res.ok || type.includes('text/html') || /^\s*<(!doctype|html)/i.test(text)) throw new Error(`missing ${path}`);
  return text;
}

export async function loadContent(env, settings, now = Date.now()) {
  const ttl = settings.story_content_cache_seconds * 1000;
  if (cache && now - cache.at < ttl && cache.root === settings.story_content_root) return cache.data;
  const root = settings.story_content_root.replace(/\/$/, '');
  const looks = Object.keys(JSON.parse(await getText(env, settings.story_looks_path)).avatars || {});
  const history = JSON.parse(await getText(env, `${root}/history/history-chapters.json`));
  const chapters = Object.fromEntries((history.chapters || []).map(c => [c.id, c]));
  const { places } = LIZ.parsePlaces(await getText(env, `${root}/places/places.txt`));
  const { eras } = LIZ.parseEras(await getText(env, `${root}/eras/eras.txt`));
  const listedText = await getText(env, `${root}/chapters/chapters.txt`);
  const listed = listedText.split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
  // A file that is listed but missing is skipped here; tools/check-content.js reports it.
  const scenes = (await Promise.all(listed.filter(f => LIZ.NAME_RULES.scene.test(f)).map(async f => {
    try { const text = await getText(env, `${root}/chapters/${f}`); return { file: f, text, scene: LIZ.parseScene(text, 'content/chapters/' + f).scene }; } catch { return null; }
  }))).filter(Boolean);
  const roles = [...new Set(scenes.flatMap(s => s.scene.cast).filter(r => r !== 'you' && /^[a-z]+(-[a-z]+)*$/.test(r)))];
  const characters = {};
  await Promise.all(roles.map(async r => { try { characters[r] = LIZ.parseCharacter(await getText(env, `${root}/characters/${r}.character`), `content/characters/${r}.character`).character; } catch {} }));
  const props = {};
  await Promise.all([...new Set(scenes.flatMap(s => s.scene.props))].filter(p => !LIZ.PROPS[p] && LIZ.NAME_RULES.prop.test(p + '.prop')).map(async p => { try { props[p] = LIZ.parseProp(await getText(env, `${root}/props/${p}.prop`), `content/props/${p}.prop`).prop; } catch {} }));
  const tags = scenes.flatMap(s => s.scene.lines.filter(l => l.choose).flatMap(l => l.choose.map(o => o.tag)));
  const data = { looks, history, chapters, places, eras, listed, listedText, scenes, characters, props, tags };
  cache = { at: now, root: settings.story_content_root, data };
  return data;
}
export const clearContentCache = () => { cache = null; };

const ROLE = /^[a-z]+(-[a-z]+)*$/;
export const slug = s => String(s).toLowerCase().replace(/['\u2019]/g, '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').split('-').filter(Boolean).slice(0, 6).join('-') || 'story';
export const lineNo = at => { const m = /line (\d+)$/.exec(at || ''); return m ? +m[1] : null; };

// The same checks as tools/check-content.js, for one new scene plus any new made-up characters it brings.
// Returns every problem in plain English; an empty list means "All good".
export function validateScene(content, text, newCharacters = [], settings) {
  const problems = [];
  if (typeof text !== 'string' || !text.trim()) return { problems: ['The scene is empty. Start with "title:", "place:", "year:", "time:", "crowd:" and "cast:" lines, then the lines people say.'], scene: null, characters: [] };
  if (text.length > settings.story_scene_max_chars) problems.push(`The scene has ${text.length} letters. Keep it under ${settings.story_scene_max_chars}; a scene is a short moment, not a whole book.`);
  if (!Array.isArray(newCharacters)) newCharacters = [];
  if (newCharacters.length > settings.story_max_characters) problems.push(`Bring at most ${settings.story_max_characters} new characters. You can also use the ones that are already in the game.`);
  const characters = { ...content.characters }, added = [];
  for (const [i, c] of newCharacters.slice(0, settings.story_max_characters).entries()) {
    const role = typeof c?.role === 'string' ? c.role.trim().toLowerCase() : '', body = typeof c?.text === 'string' ? c.text : '';
    if (!ROLE.test(role) || role.length > 40) { problems.push(`New character ${i + 1}: give a role in lowercase words joined by hyphens, for example "mama-mwila".`); continue; }
    if (role === 'you' || content.characters[role]) { problems.push(`New character "${role}": that role is already in the game. Use it as it is, or pick another role.`); continue; }
    if (body.length > 1000) { problems.push(`New character "${role}": keep the character file under 1000 letters.`); continue; }
    const { character, errors } = LIZ.parseCharacter(body, `new character ${role}`);
    problems.push(...errors);
    if (!character.madeUp) problems.push(`New character "${role}": characters in contributed stories must be made up. Add the line "made-up: yes", and do not use a real person's name.`);
    if (content.looks.length && character.look && !content.looks.includes(character.look)) problems.push(`New character "${role}": the look "${character.look}" is not one the game has. Use one of: ${content.looks.join(', ')}.`);
    characters[role] = character; added.push({ role, text: body.replace(/\r/g, '').trim() + '\n', character });
  }
  const { scene, errors } = LIZ.parseScene(text, 'your scene');
  problems.push(...errors);
  problems.push(...LIZ.checkScene(scene, { characters, places: content.places, looks: content.looks, chapters: content.chapters, props: content.props, tags: content.tags }));
  if (scene.chapter && scene.chapter !== 'opening' && content.chapters[scene.chapter] && scene.year && Math.abs(content.chapters[scene.chapter].year - scene.year) > 1) problems.push(`your scene: "chapter: ${scene.chapter}" is about ${content.chapters[scene.chapter].year}, but the scene says "year: ${scene.year}". Use the chapter for your year, or leave "chapter:" out.`);
  for (const r of scene.cast) if (r !== 'you' && !ROLE.test(r)) problems.push(`your scene: "${r}" in the cast is not a role name. Use lowercase words joined by hyphens.`);
  const fileName = scene.year ? `${scene.year}-${slug(scene.title)}.scene` : null;
  if (fileName && !LIZ.NAME_RULES.scene.test(fileName)) problems.push(`your scene: the title "${scene.title}" does not make a usable file name. Use ordinary words in the title.`);
  // Only cast members who are not in the game yet need to come with the submission.
  const used = added.filter(a => scene.cast.includes(a.role));
  for (const a of added) if (!scene.cast.includes(a.role)) problems.push(`New character "${a.role}" is not in the cast line. Add them to "cast:" or leave them out.`);
  return { problems: [...new Set(problems)], scene, characters: used, fileName };
}
