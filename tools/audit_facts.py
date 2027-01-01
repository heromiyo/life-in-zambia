# Check every fact the game shows against the research pack's status.
# Usage: python3 audit_facts.py <research dir> <web dir>
import json, re, sys
R, W = sys.argv[1], sys.argv[2]
pack = json.load(open(f'{R}/pack.json'))['files']
norm = lambda u: re.sub(r'^https?://(www\.)?', '', (u or '').strip().rstrip('/')).lower()
words = lambda t: set(re.findall(r'[a-z0-9]{4,}', (t or '').lower()))
byurl = {}
for fn, f in pack.items():
    for x in f['facts']:
        for s in x.get('sources', []):
            byurl.setdefault(norm(s.get('url')), []).append((fn, x))
def judge(text, url):
    c = byurl.get(norm(url), [])
    if not c: return 'none', None
    w = words(text); best = max(c, key=lambda fx: len(w & words(fx[1]['fact'])) / (len(w) or 1))
    ov = len(w & words(best[1]['fact'])) / (len(w) or 1)
    st = (best[1].get('status') or '').split(':')[0].strip()
    if ov < .3: return 'weak', best
    return st, best
story = json.load(open(f'{W}/story.json')); facts = json.load(open(f'{W}/facts.json'))
rows = []
def add(where, f):
    if not f or not f.get('url'): return
    st, best = judge(f.get('text'), f['url']); rows.append((st, where, f['text'][:110], f['url'], best[1]['fact'][:110] if best else '', (best[1].get('status') if best else '')))
for c in story['chapters']:
    for i, m in enumerate(c['moments']): add(f"{c['id']}.m{i}", m.get('fact'))
    for e in c.get('extra', []):
        for f in e['facts']: add(f"{c['id']}.extra:{e['title'][:30]}", f)
for p in story['presidents']:
    for f in p['facts']: add(f"pres.{p['id']}", f)
for f in facts['facts']: add(f"news.{f.get('id')}", f)
from collections import Counter
print(Counter(r[0] for r in rows))
json.dump(rows, open('/tmp/audit/rows.json', 'w'), indent=1, ensure_ascii=False)
