"""Packs the street's 3D buildings for slow connections: drops models the game never uses, then gzips the file.
The game loads street-buildings.bin.gz and falls back to the plain .bin on old browsers.
Usage: python3 tools/pack-street.py"""
import gzip, json, os, struct
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../play')
F = os.path.join(ROOT, 'assets/street/street-buildings.bin')
b = open(F, 'rb').read(); n = struct.unpack('<I', b[:4])[0]; head = json.loads(b[4:4 + n]); base = 4 + n
src = open(os.path.join(ROOT, 'engine/street/street.js')).read()
keep = {k: v for k, v in head.items() if "'" + k + "'" in src}
def layout(h):
    """Writes the kept models one after another, aligned to 4 bytes, and returns (header, data)."""
    data = bytearray(); out = {}
    for k, e in h.items():
        e = dict(e); v = e['v']; raw = b[base + head[k]['o']:base + head[k]['o'] + v * 12]; ix = b[base + head[k]['io']:base + head[k]['io'] + e['i'] * (4 if e['w'] else 2)]
        data += b'\0' * (-len(data) % 4); e['o'] = len(data); data += raw
        data += b'\0' * (-len(data) % 4); e['io'] = len(data); data += ix; out[k] = e
    return out, bytes(data)
h, data = layout(keep); j = json.dumps(h, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
out = struct.pack('<I', len(j)) + j + data
open(F, 'wb').write(out)
with open(F + '.gz', 'wb') as f: f.write(gzip.compress(out, 9, mtime=0))
print(len(head), 'models ->', len(keep), '|', len(b), '->', len(out), 'bytes, gzipped', os.path.getsize(F + '.gz'))
