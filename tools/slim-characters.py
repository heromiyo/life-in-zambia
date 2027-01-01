# Makes the character files small for phones on data bundles.
# Input: the GLB files that avatars.py writes (JPEG/PNG textures, float geometry).
# Output: the same characters with smaller textures (JPEG, and 256-colour PNG for hair that needs alpha; both
# plain glTF, no texture extension) and geometry and animation packed by gltfpack with meshopt compression
# (EXT_meshopt_compression). The game decodes them with the meshopt decoder (MIT, from the official meshoptimizer
# npm package) that sits at the end of vendor/three/GLTFLoader.js.
# WebP was tried: about 45 KB smaller per character, but EXT_texture_webp makes three.js probe WebP support with
# an Image first, which never answers in the headless smoke test and fails on old Safari, so it is not used.
#
# Usage: python3 -I slim-characters.py <gltfpack cli.js> <in dir> <out dir>
#   <gltfpack cli.js> comes from the official npm package "gltfpack" (npm install gltfpack@1.3.0, the version used).
#   <in dir> holds *.glb and moves/*.glb as avatars.py made them. Always start from those originals,
#   never from files this tool already made, so pictures are not compressed twice.
# Settings (environment): BODY=512 (body texture size), PART=512 (head, hair, hat), Q=80 (JPEG quality),
#   COLOURS=256 (palette size for hair textures with alpha).
# The maker's thumbnails (*.jpg next to the models) are saved again as progressive JPEG, quality 78, when smaller.
import json, struct, subprocess, sys, os, io, glob, shutil, tempfile
from PIL import Image

CLI, SRC, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
BODY, PART, Q = int(os.environ.get('BODY', 512)), int(os.environ.get('PART', 512)), int(os.environ.get('Q', 80))
COLOURS = int(os.environ.get('COLOURS', 256))  # hair and lashes use an alpha cut-off at 0.5, so a palette PNG is enough


def glb_read(p):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); off = 20 + n
    bl = struct.unpack('<I', b[off:off + 4])[0]; return g, bytearray(b[off + 8:off + 8 + bl])


def glb_write(p, g, binb):
    while len(binb) % 4: binb.append(0)
    if g.get('buffers'): g['buffers'][0]['byteLength'] = len(binb)  # buffer 1, if any, is gltfpack's meshopt fallback
    else: g['buffers'] = [{'byteLength': len(binb)}]
    j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(binb)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(binb), 0x004E4942) + bytes(binb)
    open(p, 'wb').write(out)


def is_alpha(im):
    return im.mode in ('RGBA', 'LA') or (im.mode == 'P' and 'transparency' in im.info)


def slim_textures(src, dst):
    """Rewrite the real binary chunk (buffer 0) with every image smaller: JPEG when opaque, palette PNG when it
    has alpha. Meshopt-compressed data in buffer 0 is moved as it is and its offsets fixed."""
    g, b = glb_read(src)
    imgs = {im['bufferView']: i for i, im in enumerate(g.get('images', []))}
    names = {}
    for m in g.get('materials', []):
        t = m.get('pbrMetallicRoughness', {}).get('baseColorTexture', {}).get('index')
        if t is not None: names[g['textures'][t].get('source')] = m['name'].lower()
    chunks = []  # (old offset, old length, owner) for every range that lives in buffer 0
    for i, bv in enumerate(g['bufferViews']):
        ext = bv.get('extensions', {}).get('EXT_meshopt_compression')
        if ext: chunks.append((ext.get('byteOffset', 0), ext['byteLength'], ('ext', i)))
        elif bv['buffer'] == 0: chunks.append((bv.get('byteOffset', 0), bv['byteLength'], ('view', i)))
    nb = bytearray()
    for off, ln, (kind, i) in sorted(chunks):
        data = bytes(b[off:off + ln])
        if kind == 'view' and i in imgs:
            ii = imgs[i]; im = Image.open(io.BytesIO(data)); size = BODY if names.get(ii, '').endswith('_body') else PART
            alpha = is_alpha(im); im = im.convert('RGBA' if alpha else 'RGB')
            if im.size[0] > size: im = im.resize((size, size * im.size[1] // im.size[0]), Image.LANCZOS)
            o = io.BytesIO()
            if alpha: im.quantize(colors=COLOURS, method=Image.FASTOCTREE, dither=Image.FLOYDSTEINBERG).save(o, 'PNG', optimize=True); mime = 'image/png'
            else: im.save(o, 'JPEG', quality=Q, optimize=True, progressive=True); mime = 'image/jpeg'
            data = o.getvalue(); g['images'][ii]['mimeType'] = mime
        while len(nb) % 4: nb.append(0)
        if kind == 'ext': g['bufferViews'][i]['extensions']['EXT_meshopt_compression'].update(byteOffset=len(nb), byteLength=len(data))
        else: g['bufferViews'][i].update(byteOffset=len(nb), byteLength=len(data))
        nb += data
    glb_write(dst, g, nb)


def pack(src, dst, extra=()):
    r = subprocess.run(['node', CLI, '-i', src, '-o', dst, '-cc', '-ce', 'ext', *extra], capture_output=True, text=True)
    if r.returncode or not os.path.exists(dst): sys.exit(f'gltfpack failed on {src}: {r.stderr or r.stdout}')


os.makedirs(OUT + '/moves', exist_ok=True)
tmp = tempfile.mkdtemp()
total = [0, 0]
for f in sorted(glob.glob(SRC + '/*.glb')):
    name = os.path.basename(f); a = tmp + '/p-' + name; b = tmp + '/w-' + name
    # geometry first (gltfpack keeps the embedded images as they are). -vpf keeps positions as floats: with
    # integer positions gltfpack moves the scale onto the node, and people.js measures height from the bind pose.
    # -kn keeps every named node: three.js r128 applies a clip track whose node is missing to the model's root,
    # so dropping the unused 'Bip01 Footsteps' node would tip the whole body over.
    pack(f, a, ['-vpf', '-kn'])
    slim_textures(a, b)
    shutil.copy(b, OUT + '/' + name)
    total[0] += os.path.getsize(f); total[1] += os.path.getsize(b)
    print(name, os.path.getsize(f) // 1024, '->', os.path.getsize(b) // 1024, 'KB')
for f in sorted(glob.glob(SRC + '/moves/*.glb')):
    name = os.path.basename(f); a = tmp + '/m-' + name
    # animations: -af 0 keeps the original keyframes (resampling at 30 Hz made most files bigger); rotations in 12 bits.
    # -ac keeps constant tracks: gltfpack would fold them into
    # this file's rest pose, which never reaches the characters, and a bone with no track keeps the last clip's pose.
    # -kn keeps the node names the tracks bind to.
    pack(f, a, ['-af', '0', '-ac', '-kn'])
    shutil.copy(a, OUT + '/moves/' + name)
    total[0] += os.path.getsize(f); total[1] += os.path.getsize(a)
    print('moves/' + name, os.path.getsize(f) // 1024, '->', os.path.getsize(a) // 1024, 'KB')
for f in sorted(glob.glob(SRC + '/*.jpg')):
    o = io.BytesIO(); Image.open(f).convert('RGB').save(o, 'JPEG', quality=78, optimize=True, progressive=True)
    data = o.getvalue() if len(o.getvalue()) < os.path.getsize(f) else open(f, 'rb').read()
    open(OUT + '/' + os.path.basename(f), 'wb').write(data); total[0] += os.path.getsize(f); total[1] += len(data)
print('total', total[0] // 1024, '->', total[1] // 1024, 'KB')
shutil.rmtree(tmp)
