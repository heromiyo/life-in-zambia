# Converts Microsoft Rocketbox avatars (MIT licence) to small GLB files for phones.
# Each avatar: geometry and skeleton from FBX2glTF, textures resized and embedded as JPEG.
# Usage: python3 -I avatars.py <FBX2glTF> <rocketbox Assets dir> <out dir>
import json, struct, subprocess, sys, os, io, glob
from PIL import Image
FBX, R, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
AV = {  # id: (folder name, label, gender); mostly Zambian, two visitors
 'm1': ('Male_Adult_12', 'Denim jacket', 'm'), 'm2': ('Male_Adult_04', 'Hoodie', 'm'), 'm3': ('Business_Male_05', 'Suit', 'm'),
 'm4': ('Sports_Male_03', 'Football kit', 'm'), 'm5': ('Construction_Male_03', 'Overalls', 'm'), 'm6': ('Male_Adult_18', 'Grey hood', 'm'),
 'f1': ('Business_Female_01', 'Office wear', 'f'), 'f2': ('Pilot_Female_02', 'Pilot', 'f'), 'f3': ('Female_Party_02', 'Party dress', 'f'),
 'f4': ('Medical_Female_01', 'Nurse', 'f'),
 'v1': ('Female_Adult_03', 'Visitor', 'f'), 'v2': ('Business_Male_01', 'Expat engineer', 'm'),
}
ANIMS = {'idle': 'static/{g}_idle_neutral_01', 'talk': 'static/{g}_gestic_talk_neutral_01', 'cheer': 'static/{g}_cheer_01', 'sit': 'static/{g}_sit_chair_idle_neutral_01', 'walk': 'xy/{g}_walk_neutral_01'}
def glb_read(p):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); off = 20 + n; bl = struct.unpack('<I', b[off:off + 4])[0]; return g, bytearray(b[off + 8:off + 8 + bl])
def glb_write(p, g, binb):
    while len(binb) % 4: binb.append(0)
    g['buffers'] = [{'byteLength': len(binb)}]
    j = json.dumps(g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(binb)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(binb), 0x004E4942) + bytes(binb)
    open(p, 'wb').write(out)
def jpg(im, size, q=82):
    im = im.convert('RGB').resize((size, size), Image.LANCZOS); b = io.BytesIO(); im.save(b, 'JPEG', quality=q, optimize=True, progressive=True); return b.getvalue()
def png(im, size):
    im = im.resize((size, size), Image.LANCZOS); b = io.BytesIO(); im.save(b, 'PNG', optimize=True); return b.getvalue()
man = {'avatars': {}, 'anims': {}}
os.makedirs(OUT, exist_ok=True)
for id_, (name, label, gender) in AV.items():
    src = glob.glob(f'{R}/Avatars/*/{name}/Export/{name}.fbx')[0]; tex = os.path.dirname(os.path.dirname(src)) + '/Textures/'
    tmp = f'/tmp/fbx/{name}'; subprocess.run([FBX, '-b', '--pbr-metallic-roughness', '-o', tmp, src], capture_output=True)
    g, binb = glb_read(tmp + '.glb')
    g.pop('animations', None)
    images, textures, mats = [], [], g['materials']
    opq = sorted(glob.glob(tex + '*opacity*'))
    for mi, m in enumerate(mats):
        nm = m['name'].lower(); part = nm.split('_', 1)[1] if '_' in nm else 'body'
        # eyelashes and hair strands use their own colour map plus the opacity map; head and body stay solid
        col = sorted(glob.glob(tex + f'*{part}_color*')) or sorted(glob.glob(tex + '*head_color*'))
        if not col: continue
        im = Image.open(col[0])
        alpha = None
        if part == 'opacity' and im.mode == 'RGBA': alpha = im.getchannel('A')
        if alpha is not None:
            rgba = im.convert('RGB'); rgba.putalpha(alpha); data, mime = png(rgba, 512), 'image/png'; m['alphaMode'] = 'MASK'; m['alphaCutoff'] = .5; m['doubleSided'] = True
        else:
            data, mime = jpg(im, 1024 if part == 'body' else 512), 'image/jpeg'
        while len(binb) % 4: binb.append(0)
        g.setdefault('bufferViews', []).append({'buffer': 0, 'byteOffset': len(binb), 'byteLength': len(data)}); binb += data
        images.append({'bufferView': len(g['bufferViews']) - 1, 'mimeType': mime}); textures.append({'source': len(images) - 1, 'sampler': 0})
        m['pbrMetallicRoughness'] = {'baseColorTexture': {'index': len(textures) - 1}, 'metallicFactor': 0, 'roughnessFactor': .85}
        m.pop('normalTexture', None); m.pop('extras', None)
    g['images'] = images; g['textures'] = textures; g['samplers'] = [{'magFilter': 9729, 'minFilter': 9987}]
    out = f'{OUT}/{id_}.glb'; glb_write(out, g, binb)
    man['avatars'][id_] = {'label': label, 'g': gender, 'src': name, 'kb': os.path.getsize(out) // 1024}
    print(id_, name, os.path.getsize(out) // 1024, 'KB')
for g_ in ('' if os.environ.get('NO_ANIMS') else 'mf'):
    for k, pth in ANIMS.items():
        d, f = pth.split('/'); f = f.format(g=g_)
        src = f'{R}/Animations/all_animations_max_motextr_{d}/{f}.max.fbx'
        tmp = f'/tmp/fbx/anim_{g_}_{k}'; subprocess.run([FBX, '-b', '-o', tmp, src], capture_output=True)
        g, binb = glb_read(tmp + '.glb')
        # keep only skeleton and animation: drop meshes, materials and images
        for n in g['nodes']: n.pop('mesh', None); n.pop('skin', None)
        for k2 in ('meshes', 'materials', 'images', 'textures', 'samplers', 'skins'): g.pop(k2, None)
        out = f'{OUT}/moves/{"women" if g_ == "f" else "men"}-{k}.glb'; glb_write(out, g, binb)
        man['anims'][f'{g_}_{k}'] = os.path.getsize(out) // 1024
        print(out, os.path.getsize(out) // 1024, 'KB', len(g.get('animations', [])), 'anims')
json.dump(man, open(f'{OUT}/people_avatars.json', 'w'), indent=1)
if not os.environ.get('NO_ANIMS'): json.dump(man, open(f'{OUT}/looks.json', 'w'), indent=1)
