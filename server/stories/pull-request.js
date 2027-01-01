// Turns an approved story into a GitHub pull request: a new scene file, any new made-up characters,
// and its line in chapters.txt. The token is read from the Worker secret GITHUB_TOKEN, never from code.
// With no token or no repo set, it returns the prepared patch so a maintainer can apply it by hand.

const mdSafe = s => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/[`<>\[\]|*_#]/g, '').replace(/\s+/g, ' ').trim();
const day = ms => new Date(ms).toISOString().slice(0, 10);

export function preparePullRequest(sub, signoffs, settings, content) {
  const dir = settings.story_repo_content_dir.replace(/\/$/, '');
  let fileName = sub.file_name;
  if (content.listed.includes(fileName)) fileName = fileName.replace(/\.scene$/, `-${sub.id.slice(0, 4)}.scene`);
  const page = `${settings.story_public_site.replace(/\/$/, '')}/review/${sub.id}`;
  const header = `# Added from public submission ${sub.id}, reviewed in public and approved by the review panel on ${day(Date.now())}.\n# Sources are listed in the pull request and on the review page ${page}\n`;
  const scene = header + sub.scene.replace(/\r/g, '').replace(/\n*$/, '\n');
  const files = [{ path: `${dir}/chapters/${fileName}`, content: scene, isNew: true }];
  const warnings = [];
  for (const c of sub.characters || []) {
    if (content.characters[c.role]) warnings.push(`The role "${c.role}" was added to the game after this story was submitted. Check the two characters do not clash.`);
    files.push({ path: `${dir}/characters/${c.role}.character`, content: `# Made-up character from public submission ${sub.id}.\n${c.text.replace(/\r/g, '').replace(/\n*$/, '\n')}`, isNew: true });
  }
  const chaptersPath = `${dir}/chapters/chapters.txt`, before = content.listedText, after = before.replace(/\n*$/, '\n') + fileName + '\n';
  const title = `Add story: ${mdSafe(sub.title).slice(0, 80)} (${sub.year})`;
  const branch = `story/${fileName.replace(/\.scene$/, '').slice(0, 60)}-${sub.id.slice(0, 6)}`;
  const src = (sub.sources || []).map((s, i) => `${i + 1}. ${s.publisher ? mdSafe(s.publisher) + ': ' : ''}${s.url}${s.lines?.length ? ` (backs up line${s.lines.length > 1 ? 's' : ''} ${s.lines.join(', ')})` : ''}${s.check ? `, link check: ${s.check}` : ''}`);
  const facts = (sub.scene.match(/\[fact \d+\]/gi) || []).length;
  const body = [
    `A story from the public, approved by the Life in Zambia review panel.`, '',
    `- Scene: \`${fileName}\` (${sub.year}, place: ${mdSafe(sub.place)}${sub.chapter ? `, chapter: ${mdSafe(sub.chapter)}` : ''})`,
    `- Public review page: ${page}`,
    `- Community votes: ${sub.useful || 0} useful, ${sub.problems || 0} problem reports`,
    `- Political: ${sub.political ? 'yes, both-sides rule applied' : 'no'}`,
    `- Facts linked from the game's cleared chapter facts: ${facts}`,
    sub.github_issue ? `- Closes #${sub.github_issue}` : null, '',
    '## Sources', ...(src.length ? src : ['None beyond the linked chapter facts.']), '',
    '## Automatic checks',
    '- Story format: passed `play/engine/story/story.js` (the same check as `node tools/check-content.js`)',
    '- Sources: every historical line has a source or a linked fact; links are https and opened',
    '- Safety filter, personal data, duplicates and both-sides rule: passed',
    ...(sub.flags || []).map(f => `- Held for the panel: ${mdSafe(f)}`),
    ...(sub.checks?.notes || []).map(n => `- Note: ${mdSafe(n)}`), '',
    '## Panel sign-off',
    ...signoffs.map(s => `- ${mdSafe(s.name)}, ${s.role}, approved on ${day(s.at)}`), '',
    ...(warnings.length ? ['## Check before merging', ...warnings.map(w => `- ${w}`), ''] : []),
    'Before merging, run `node tools/check-content.js`. No personal data was collected about the writer or the voters.',
  ].filter(x => x !== null).join('\n');
  const commitMessage = `Add story ${fileName} from public submission ${sub.id}`;
  return { repo: settings.story_github_repo, base: settings.story_github_base_branch, branch, title, body, commitMessage, fileName, files, chapters: { path: chaptersPath, before, after, line: fileName }, patch: makePatch(files, chaptersPath, before, [fileName]) };
}

// A patch that `git apply` accepts, for the no-token case.
export function makePatch(files, chaptersPath, before, added) {
  const out = [];
  for (const f of files) {
    const lines = f.content.replace(/\n$/, '').split('\n');
    out.push(`diff --git a/${f.path} b/${f.path}`, 'new file mode 100644', '--- /dev/null', `+++ b/${f.path}`, `@@ -0,0 +1,${lines.length} @@`, ...lines.map(l => '+' + l));
  }
  const endsNl = before.endsWith('\n'), old = (endsNl ? before.slice(0, -1) : before).split('\n');
  const ctx = Math.min(3, old.length), start = old.length - ctx + 1, keep = old.slice(old.length - ctx);
  out.push(`diff --git a/${chaptersPath} b/${chaptersPath}`, `--- a/${chaptersPath}`, `+++ b/${chaptersPath}`);
  if (endsNl) out.push(`@@ -${start},${ctx} +${start},${ctx + added.length} @@`, ...keep.map(l => ' ' + l), ...added.map(l => '+' + l));
  else out.push(`@@ -${start},${ctx} +${start},${ctx + added.length} @@`, ...keep.slice(0, -1).map(l => ' ' + l), '-' + keep[keep.length - 1], '\\ No newline at end of file', '+' + keep[keep.length - 1], ...added.map(l => '+' + l));
  return out.join('\n') + '\n';
}

const b64 = s => { const b = new TextEncoder().encode(s); let x = ''; for (let i = 0; i < b.length; i += 0x8000) x += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(x); };
const unb64 = s => new TextDecoder().decode(Uint8Array.from(atob(String(s).replace(/\s/g, '')), c => c.charCodeAt(0)));
const enc = p => p.split('/').map(encodeURIComponent).join('/');

export async function openPullRequest(prep, env, settings, fetchImpl = (u, o) => fetch(u, o)) {
  const prepared = { prepared: true, branch: prep.branch, title: prep.title, body: prep.body, files: prep.files.map(f => f.path).concat(prep.chapters.path), patch: prep.patch };
  if (!env.GITHUB_TOKEN) return { ...prepared, reason: 'No GITHUB_TOKEN secret is set, so the pull request was prepared but not sent.' };
  if (!prep.repo) return { ...prepared, reason: 'No GitHub repository is set in the admin settings (story_github_repo), so the pull request was prepared but not sent.' };
  const api = `https://api.github.com/repos/${prep.repo}`;
  const gh = async (method, path, body) => {
    const r = await fetchImpl(api + path, { method, headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'lifeinzambia-review', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(`GitHub ${method} ${path.split('?')[0]} answered ${r.status}${data.message ? ': ' + String(data.message).slice(0, 200) : ''}`);
    return data;
  };
  try {
    const base = await gh('GET', `/git/ref/heads/${enc(prep.base)}`);
    await gh('POST', '/git/refs', { ref: `refs/heads/${prep.branch}`, sha: base.object.sha });
    for (const f of prep.files) await gh('PUT', `/contents/${enc(f.path)}`, { message: prep.commitMessage, content: b64(f.content), branch: prep.branch });
    const cur = await gh('GET', `/contents/${enc(prep.chapters.path)}?ref=${encodeURIComponent(prep.branch)}`);
    const text = unb64(cur.content);
    if (!text.split('\n').map(s => s.trim()).includes(prep.chapters.line)) await gh('PUT', `/contents/${enc(prep.chapters.path)}`, { message: prep.commitMessage, content: b64(text.replace(/\n*$/, '\n') + prep.chapters.line + '\n'), sha: cur.sha, branch: prep.branch });
    const pr = await gh('POST', '/pulls', { title: prep.title, head: prep.branch, base: prep.base, body: prep.body, maintainer_can_modify: true });
    return { prepared: false, url: pr.html_url, number: pr.number, branch: prep.branch, title: prep.title };
  } catch (e) {
    return { ...prepared, error: String(e.message || e).slice(0, 300), reason: 'GitHub did not accept the pull request; the patch is kept so a maintainer can apply it.' };
  }
}
