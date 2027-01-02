#!/usr/bin/env python3
"""Records the story's lines with Kokoro (Apache 2.0), with one voice made by a computer, af_heart. It is not
Zambian: the game says so. Zambian names are said the way tools/voice/say.txt writes them.

Needs Python 3.10 to 3.12, ffmpeg, and: pip install kokoro-onnx "misaki[en]" soundfile
plus kokoro-v1.0.onnx and voices-v1.0.bin from https://github.com/thewh1teagle/kokoro-onnx/releases
Usage: python tools/voice/make-voice.py <folder with the two model files> [--all] [--only text] [--part 0/3]
It records only what is missing. --all records everything again; then raise VOICE in read-aloud.js, so phones fetch it."""
import json, os, re, subprocess, sys, tempfile
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
from misaki import en, espeak

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..')
MODELS = sys.argv[1]; ALL = '--all' in sys.argv; ONLY = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None
# who speaks with which voice, and how fast
CAST = {} # the owner chose one calm voice for everybody; another character can get another voice here, as 'Uncle Bwalya': ('bm_fable', .95)
ONE = ('af_heart', .82) # as calm as the man's voice whose names the owner approved: sentences last as long

def sounds(word):
    """ka-U-nda -> kaˈuːndə-like phonemes in the letters Kokoro was taught"""
    out = ''
    for part in word.split('-'):
        strong = part.isupper(); p = part.lower()
        for a, b in (("ng'", 'ŋ'), ('ng', 'ŋɡ'), ('ny', 'nj'), ('ch', 'ʧ'), ('sh', 'ʃ'), ('j', 'ʤ'), ('y', 'j'), ('r', 'ɹ')): p = p.replace(a, b.upper() if b == 'nj' else b)
        p = p.replace('NJ', 'nj')
        for v, weak, full in (('a', 'a', 'ɑː'), ('e', 'ɛ', 'ɛ'), ('i', 'i', 'iː'), ('o', 'ɔ', 'ɔː'), ('u', 'u', 'uː')):
            if v in p: p = p.replace(v, ('ˈ' + full) if strong else weak, 1); break
        out += p
    return out
SAY = {}
for l in open(os.path.join(HERE, 'say.txt'), encoding='utf8'):
    l = l.strip()
    if l and l[0] != '#': w, s = l.split(':', 1); SAY[w] = sounds(s.strip())
WORDS = re.compile(r"(?<![\w'])(" + '|'.join(sorted(map(re.escape, SAY), key=len, reverse=True)) + r")('s)?(?![A-Za-z]|'[a-z])", re.I)
LOOK = {k.lower(): v for k, v in SAY.items()}
TH = {1: 'first', 2: 'second', 3: 'third', 21: 'twenty-first', 22: 'twenty-second', 23: 'twenty-third', 31: 'thirty-first'}
MONTH = 'January|February|March|April|May|June|July|August|September|October|November|December'
def plain(t):
    t = re.sub(r'\bK(\d+)-(\d+)\b', r'\1 to \2 kwacha', t); t = re.sub(r'\b(\d+) ?kg bag', r'\1 kilogram bag', t); t = re.sub(r'\bUS\$(\d[\d,.]*\d|\d)( (?:thousand|million|billion))?', r'\1\2 US dollars', t)
    t = re.sub(r'\bK ?(\d[\d,.]*\d|\d)( (?:thousand|million|billion))?', r'\1\2 kwacha', t)
    t = re.sub(r'\$(\d[\d,.]*\d|\d)( (?:thousand|million|billion))?', r'\1\2 dollars', t)
    th = lambda n: n + ('th' if 10 < int(n) < 14 else {1: 'st', 2: 'nd', 3: 'rd'}.get(int(n) % 10, 'th'))
    t = re.sub(r'\b(\d{1,2})-(\d{1,2}) (' + MONTH + r')\b', lambda m: f"the {th(m[1])} and {th(m[2])} of {m[3]}", t) # 20-21 January
    t = re.sub(r'\b\d+(?:-\d+){2,}\b', lambda m: m[0].replace('-', ', '), t) # 10-10-5-3: single numbers
    t = re.sub(r'\b(\d{1,2}) (' + MONTH + r')\b', lambda m: f"the {m[1]}{'th' if 10 < int(m[1]) < 14 else {1: 'st', 2: 'nd', 3: 'rd'}.get(int(m[1]) % 10, 'th')} of {m[2]}", t)
    t = re.sub(r'\b([Tt]he) the\b', r'\1', t); t = re.sub(r'\b(On|In|By|From|Since|Until) the ', r'\1 the ', t)
    t = re.sub(r'(\d) ?km (road|railway|line|walk)\b', r'\1 kilometre \2', t); t = re.sub(r'(\d) ?km\b', r'\1 kilometres', t); t = re.sub(r'(\d) ?kg\b', r'\1 kilograms', t); t = re.sub(r'(\d) ?ha\b', r'\1 hectares', t); t = re.sub(r'(\d) ?ml\b', r'\1 millilitres', t)
    t = re.sub(r'\b(\d+)-(\d+)\b', r'\1 to \2', t); t = t.replace('UNZA', 'Unza').replace('UNIP', 'Unip').replace('TAZARA', 'Tazara')
    return t
g2p = en.G2P(trf=False, british=True, fallback=espeak.EspeakFallback(british=True))
EXTRA = {'unza': 'ˈuːnzə', 'unip': 'jˈuːnɪp', 'tazara': 'tazˈɑːɹa'}
def like_him(p):
    """The owner approved how the man says the names. The lady opens an o towards "a" and runs u and o together, where he does not; these letters make her say them as he does."""
    return p.replace('uɔ', 'uwɔ').replace('uˈɔ', 'uwˈɔ').replace('ɔː', 'O').replace('ɔ', 'O')
def phonemes(text, voice=ONE[0]):
    say = like_him if voice[0] == 'a' else (lambda p: p)
    t = WORDS.sub(lambda m: f"[{m[1]}](/{say(LOOK[m[1].lower()])}{'z' if m[2] else ''}/)", plain(text)); t = re.sub(r'\b(Unza|Unip|Tazara)\b', lambda m: f"[{m[1]}](/{EXTRA[m[1].lower()]}/)", t)
    return g2p(t)[0]

def main():
    lines = json.loads(subprocess.check_output(['node', os.path.join(HERE, 'list-lines.js'), '--json'])); out = subprocess.check_output(['node', '-p', f"require({json.dumps(os.path.join(HERE, 'list-lines.js'))}).OUT"], text=True).strip(); os.makedirs(out, exist_ok=True)
    part, parts = map(int, sys.argv[sys.argv.index('--part') + 1].split('/')) if '--part' in sys.argv else (0, 1) # several at once on a big computer: --part 0/3, --part 1/3, --part 2/3
    k = Kokoro(os.path.join(MODELS, 'kokoro-v1.0.onnx'), os.path.join(MODELS, 'voices-v1.0.bin')); n = 0
    for l in lines[part::parts]:
        f = os.path.join(out, l['key'])
        if (os.path.exists(f + '.mp3') and os.path.exists(f + '.webm') and not ALL) or (ONLY and ONLY not in l['text']): continue
        voice, speed = CAST.get(l['who'], ONE); a, sr = k.create(phonemes(l['text'], voice), voice=voice, speed=speed, is_phonemes=True)
        loud = np.where(np.abs(a) > .01)[0]; a = a[max(0, loud[0] - sr // 50): loud[-1] + sr // 8] if len(loud) else a; a = a * min(.09 / max(1e-6, float(np.sqrt(np.mean(a ** 2)))), .95 / max(1e-6, float(np.abs(a).max())))
        # small files: Opus for nearly every phone, MP3 for the ones that cannot play it
        with tempfile.NamedTemporaryFile(suffix='.wav') as w:
            sf.write(w.name, a, sr); go = ['ffmpeg', '-y', '-loglevel', 'error', '-i', w.name, '-ac', '1', '-map_metadata', '-1']
            subprocess.run(go + ['-c:a', 'libopus', '-b:a', '16k', '-vbr', 'on', '-application', 'voip', '-frame_duration', '60', f + '.webm'], check=True); subprocess.run(go + ['-ar', '24000', '-b:a', '24k', '-write_xing', '0', f + '.mp3'], check=True)
        n += 1
        if n % 50 == 0: print(n, flush=True)
    print('recorded', n)
    if parts == 1: print(subprocess.check_output(['node', os.path.join(HERE, 'list-lines.js'), '--tidy'], text=True))
if __name__ == '__main__': main()
