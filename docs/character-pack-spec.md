# Character packs: how Zambian 3D artists can add people to Life in Zambia

This is the spec for adding a new person ("a look") to the game: a Lusaka vendor, a Copperbelt miner, a grandmother in her church clothes. It says what file to make, how big it can be, what to call it, what to write about it, and how to test it before you send it in.

The short version: one GLB file, one skinned mesh on the game's "Bip01" skeleton, under 10,000 triangles and 1 MB, your own work under CC BY 4.0 or CC0, no real person's face without written permission, and clothing that a source backs up for the era you say it belongs to.

> **The easy way is now [add your 3D model](add-your-3d-model.md):** any standard skeleton works (Mixamo, Rigify, Unreal, Unity, Godot, VRM) and no movements are needed. This page is for a look that joins the built-in set, shared by the whole crowd.

Copy `docs/templates/new-look.character-pack.md`, fill it in, and send it with your files.

## 1. How the game uses a look

- Every look is a file `play/assets/characters/<id>.glb` plus a picture `play/assets/characters/<id>.jpg`, listed in `play/assets/characters/looks.json`.
- The game loads the mesh, then plays shared movements on it: idle, walk, talk, cheer and sit. There is one set for men (`moves/men-*.glb`) and one for women (`moves/women-*.glb`). The `g` field in looks.json picks which set a look uses.
- The movements are matched to bones by name. They set both the rotation and the position of about 80 bones every frame, so the bones take the lengths of the Rocketbox body the movements were made for. A mesh built for very different proportions (a small child, a very large body) will be stretched to an adult shape. See section 3 for what that means for children.
- The game scales every look to the same height itself (1.72 m, with small random changes in crowds). Model at real-world scale in metres anyway, so proportions are right.
- The game uses only the base colour texture. It drops normal maps and sets every material to non-metal with roughness 0.85. Paint fabric folds, pattern and wear into the colour texture.
- Crowds of 20 to 30 people stand on the street at once, on cheap Android phones. Every material is a separate draw for every person on screen, and every vertex is moved by the skeleton every frame. That is why the budgets below are strict.

## 2. The file

| Item | Rule |
| --- | --- |
| Format | glTF 2.0 binary (`.glb`), textures embedded. Not `.gltf` with separate files, not FBX, not OBJ. |
| Meshes | One skinned mesh (one mesh node with one skin). Clothes, body, hair and head are all in it. |
| Skeleton | The Rocketbox "Bip01" skeleton, with the 80 joint names listed below, spelled exactly (spaces included). Same names for men and women. |
| Weights | At most 4 bone weights per vertex (`JOINTS_0` and `WEIGHTS_0` only). |
| Materials | 2 is best (body, head). 3 at most, and the third only for hair or lashes that need see-through edges. |
| Textures | Base colour only. One 1024 x 1024 JPEG for the body, one 512 x 512 JPEG for the head. If hair needs see-through edges, one 512 x 512 PNG with alpha, set to alpha mode MASK. |
| Not allowed | Animations inside the file (the game's moves are shared), morph targets or shape keys, cameras, lights, Draco or meshopt compression (the game has no decoder), KTX2 or Basis textures, textures larger than 1024. |
| Pose | Rest (bind) pose matching the game's existing looks. Open `play/assets/characters/m1.glb` (men) or `f1.glb` (women) in Blender or any glTF viewer and match it. |

Where to start: the easiest safe route is to import `m1.glb` or `f1.glb` into Blender, keep its armature, delete its mesh, and skin your own mesh to that armature. The existing looks come from Microsoft Rocketbox avatars under the MIT licence, so reusing the armature is allowed; keep the MIT notice if you reuse any Rocketbox mesh or texture (section 6).

### The 80 joints

Every one of these must exist in the skin, with exactly this spelling. The face joints (eyes, jaw, lips, brows) are in the list because the movements include them; you may weight nothing to them, but they must be there.

```
Bip01 Pelvis, Bip01 Spine, Bip01 Spine1, Bip01 Spine2, Bip01 Neck, Bip01 Head,
Bip01 L Clavicle, Bip01 L UpperArm, Bip01 L Forearm, Bip01 L Hand,
Bip01 L Finger0, Bip01 L Finger01, Bip01 L Finger02, Bip01 L Finger1, Bip01 L Finger11, Bip01 L Finger12,
Bip01 L Finger2, Bip01 L Finger21, Bip01 L Finger22, Bip01 L Finger3, Bip01 L Finger31, Bip01 L Finger32,
Bip01 L Finger4, Bip01 L Finger41, Bip01 L Finger42,
Bip01 R Clavicle, Bip01 R UpperArm, Bip01 R Forearm, Bip01 R Hand,
Bip01 R Finger0, Bip01 R Finger01, Bip01 R Finger02, Bip01 R Finger1, Bip01 R Finger11, Bip01 R Finger12,
Bip01 R Finger2, Bip01 R Finger21, Bip01 R Finger22, Bip01 R Finger3, Bip01 R Finger31, Bip01 R Finger32,
Bip01 R Finger4, Bip01 R Finger41, Bip01 R Finger42,
Bip01 L Thigh, Bip01 L Calf, Bip01 L Foot, Bip01 L Toe0,
Bip01 R Thigh, Bip01 R Calf, Bip01 R Foot, Bip01 R Toe0,
Bip01 MJaw, Bip01 MBottomLip, Bip01 MUpperLip, Bip01 MTongue, Bip01 MNose, Bip01 MMiddleEyebrow,
Bip01 REye, Bip01 LEye, Bip01 REyeBlinkTop, Bip01 LEyeBlinkTop, Bip01 REyeBlinkBottom, Bip01 LEyeBlinkBottom,
Bip01 RMouthBottom, Bip01 LMouthBottom, Bip01 RMouthCorner, Bip01 LMouthCorner, Bip01 RUpperlip, Bip01 LUpperlip,
Bip01 RMasseter, Bip01 LMasseter, Bip01 RCaninus, Bip01 LCaninus, Bip01 RCheek, Bip01 LCheek,
Bip01 RInnerEyebrow, Bip01 LInnerEyebrow, Bip01 ROuterEyebrow, Bip01 LOuterEyebrow
```

Above the pelvis the file also has the parent nodes `Bip01` and `Bip01 Footsteps`, as in m1.glb. The movement files add "Nub" end bones and two helpers; your file does not need them.

## 3. Children, elders and other bodies

- **Adults and elders of adult build** work today with the skeleton above. An elder will move like the adults (same walk, same idle). A slower, stooped elder walk would need new movement files, which is a separate job.
- **Children do not work yet.** The movements set bone positions for an adult body, so a child mesh would be stretched to adult proportions. A child look needs three more things: (1) a child skeleton with the same 80 joint names, (2) a child set of the five movements (idle, walk, talk, cheer, sit) made for that skeleton, saved as `moves/children-<move>.glb`, and (3) a small change in `play/engine/people/people.js` so that `g: "c"` loads the children's set. Until all three exist, do not send child looks. If you can make child movements, say so in your pack and the game's owner will plan the engine change.
- **Very tall, short or heavy adults** will be pulled to the standard adult shape by the movements. Keep body proportions within the range of the existing looks.

## 4. Budgets for cheap Android phones

Measured on the 12 looks in the game today (1 January 2027):

| | Smallest | Largest | Typical |
| --- | --- | --- | --- |
| Triangles | 6,434 (m6) | 9,874 (f3) | about 8,700 |
| Vertices | 4,043 (m6) | 6,738 (f3) | about 5,400 |
| Materials | 2 | 4 (m5) | 3 |
| Textures | 1024 JPEG body + 512 JPEG head, plus a 512 PNG hair map on 7 of 12 | | |
| File size | 423 KB (m6) | 1,078 KB (f3) | about 770 KB |
| Skinned joints | 80 | 80 | 80 |

The large files are large because of the 512 PNG hair maps (194 to 397 KB each). The proposed budgets for new looks:

| Budget | Target | Hard limit |
| --- | --- | --- |
| Triangles | 8,000 | 10,000 |
| Vertices | 6,000 | 7,000 |
| Materials | 2 | 3 |
| Body texture | 1024 x 1024 JPEG, quality about 82, under 200 KB | 1024 x 1024 |
| Head texture | 512 x 512 JPEG, under 40 KB | 512 x 512 |
| Hair with alpha | avoid; if needed, 512 x 512 PNG | 512 x 512, under 300 KB |
| GLB file | 700 KB | 1 MB |
| Thumbnail | 150 x 230 JPEG, under 15 KB | same size |

Why these numbers: a crowd of 30 people at 3 materials is 90 draws per frame, at 2 materials it is 60. A 1024 texture takes about 5 MB of graphics memory once loaded; a 2048 texture takes about 21 MB, which a cheap phone cannot spare for one look. Spend triangles on the silhouette (head, hands, the hem of a dress or chitenge), not on buttons or folds you can paint.

How to measure your file: paste this into a file called `measure.js` next to your GLB and run `node measure.js your-look.glb` (Node only, no installs).

```js
const b = require('fs').readFileSync(process.argv[2]), n = b.readUInt32LE(12), g = JSON.parse(b.slice(20, 20 + n));
let tris = 0, verts = 0; for (const m of g.meshes || []) for (const p of m.primitives) { verts += g.accessors[p.attributes.POSITION].count; tris += (p.indices != null ? g.accessors[p.indices].count : g.accessors[p.attributes.POSITION].count) / 3; }
const joints = (g.skins || [])[0] ? g.skins[0].joints.map(i => g.nodes[i].name) : [];
console.log({ kb: b.length >> 10, meshes: (g.meshes || []).length, tris, verts, materials: (g.materials || []).length, images: (g.images || []).length, joints: joints.length, animations: (g.animations || []).length, extensions: g.extensionsUsed || [] });
```

## 5. Names and looks.json

**File names:** lowercase words joined by hyphens, describing the look, not the person. The id is the file name without `.glb`.

- Good: `woman-chitenge-wrap.glb`, `miner-overalls-1970s.glb`, `elder-man-church-suit.glb`
- Not allowed: `Woman_Chitenge.glb` (capitals, underscore), `mrs-banda.glb` (a real or named person), `look1.glb` (says nothing)
- The thumbnail has the same id: `woman-chitenge-wrap.jpg`.
- The 12 looks already in the game use short ids (m1 to m6, f1 to f4, v1, v2). They stay as they are, because scenes and era files point at them.

**looks.json:** add one entry under `"avatars"`, keyed by the id.

```json
"woman-chitenge-wrap": {
  "label": "Chitenge wrap",
  "g": "f",
  "src": "own work",
  "kb": 612,
  "credit": "Character \"Chitenge wrap\" by Your Name, CC BY 4.0",
  "licence": "CC BY 4.0"
}
```

| Field | Needed | What it is |
| --- | --- | --- |
| key | yes | The id, same as the file name. |
| `label` | yes | What players see under the picture in the character maker. Two or three plain words about the clothes, not a name. |
| `g` | yes | Which movement set: `"m"` (men) or `"f"` (women). `"c"` (children) only once section 3 is done. |
| `src` | yes | Where it came from: `"own work"`, or the name of the free model you started from. |
| `kb` | yes | File size in KB. |
| `credit` | new | The credit line, exactly as it should be shown. |
| `licence` | new | `CC BY 4.0`, `CC0` or `MIT` (if it reuses Rocketbox parts). |

The game reads only `label` and `g` today and ignores the other fields, so adding `credit` and `licence` breaks nothing. Showing credits in the game is the game owner's job.

To use a look in a scene or an era, put its id in a `.character` file (`look: woman-chitenge-wrap`) or in `play/content/eras/eras.txt`. `node tools/check-content.js` will tell you if an id there is not in looks.json.

## 6. Licence and permission

- The mesh, the textures and the thumbnail must be your own work, or free material whose licence allows reuse and changes.
- Release your pack under **CC BY 4.0** (people must credit you) or **CC0** (no conditions). Say which in the template.
- Credit line format: `Character "<label>" by <your name>, <licence>`. You can use a studio or a handle instead of your full name.
- If you reuse any part of a Rocketbox avatar (mesh, texture, skeleton), the MIT licence applies to that part: keep the line `Microsoft Rocketbox avatars, MIT licence` in your template.
- Textures from photos: only photos you took yourself, or photos under CC0 or CC BY with the credit written in the template. No textures taken from stock sites, Google Images, social media or other games.
- **No real person's likeness without written permission.** That includes faces, famous clothing that points to one person, and tattoos. The game never recreates real presidents or politicians as 3D characters; real people appear only in real photos with their source. If you model a relative or a friend, get their written permission first and keep it; do not send it to us, just confirm in the template that you have it.
- **No logos or crests** you do not own: no football club or FAZ badges, no brand names, no party symbols. Use plain colours or your own patterns. A look that should read as "a fan" or "a campaign T-shirt" uses made-up designs.
- By sending a pack you confirm you have the right to license it this way. Packs are reviewed in public before they go in the game.

## 7. Clothing by era: what we can support and what needs a source

The game's rule for history is that nothing is shown as fact without two independent sources. Clothes are part of that: a look tagged "1970s" makes a claim about the 1970s. This section lists what the project's research pack (`research/`, checked 1 January 2027) already supports, what rests on one source, and what still needs sources. It does not guess.

**Cleared (two or more sources):**

| Era | What the sources support | Where |
| --- | --- | --- |
| 1960 | Photographs of UNIP demonstrations in Lusaka during Iain Macleod's visit, 27 March 1960. Use them as reference for crowd clothing. | The National Archives UK on Flickr, CO 1069/125 (research/images.md) |
| 1964 | Seven photographs of the British Information Services office opening in Lusaka, 25 June 1964, with men in suits. Reference for 1964 men's office dress. | The National Archives UK on Flickr, CO 1069/126 (research/images.md) |
| 1960s to 1980s | The "Kaunda suit": a safari jacket with trousers, worn often by Kaunda, rarely with a necktie. It peaked in fashion in the late 1970s and 1980s. | Times of Zambia (2021-06-25), The New Times (2021-06-21), Chatham House (2021-07-06) |
| 1980s to 1990s onward | Salaula: imported second-hand clothes sold from bales. The trade grew in the 1980s and expanded through the 1990s. The word is Bemba for rummaging through a pile. | Elkins review of Hansen (2002), National Humanities Center, Culture Trip, Wikipedia (research/slang.md, era-1991-2011.md) |
| 2001 | Campaigners against a third term wore green ribbons. Only for the 2001 chapter. | IRIN (2001-05-09), SAIIA Occasional Paper 6 (2008) |
| 2010s to 2020s | Free-licence photos of everyday dress: vendors and women selling food along the TAZARA line (2012), Lusaka street (2011), election day (2026), minibuses. Reference only; check each photo's licence and credit. | Wikimedia Commons entries in research/images.md |

Do not put a Kaunda suit on a 1961 to 1964 character: the research found no dated source for when Kaunda took up the safari suit, and in June 1964 TIME describes ministers in "freedom shirts" instead.

**One source only (needs a second before it goes in):**

| Era | Point | The one source |
| --- | --- | --- |
| 1964 | UNIP ministers wore slogan-printed "freedom shirts". | TIME, 5 June 1964 |
| 1970s | Zamrock musicians and fans wore Afros, platform boots and bell-bottoms. | The Appendix (2014) |
| All eras | Chitenge, the colourful printed cotton wrap cloth, is sold in many styles at COMESA Market. | Culture Trip (2018, updated 2024) |

**Needs a source (nothing in the research pack yet):** everything in the grid below. These are the looks the game most needs, and the points where artists can help most by bringing evidence.

| | Day to day | At work | At church | At celebrations (weddings, kitchen parties, Independence Day) |
| --- | --- | --- | --- | --- |
| Men | needs a source, every decade | needs a source (miners, clerks, minibus crews, farmers, teachers) | needs a source | needs a source |
| Women | needs a source, every decade (including when and how chitenge was worn) | needs a source (market traders, nurses, teachers, office staff) | needs a source | needs a source |
| Children | needs a source (school uniforms by decade, play clothes) | not applicable | needs a source | needs a source |
| Elders | needs a source | needs a source | needs a source | needs a source |

What counts as a source for clothing:

- A dated photograph with a caption saying where and when, from an archive, museum, newspaper or book. The National Archives UK "Africa Through a Lens" album is already in the research pack. Other places worth asking: the National Archives of Zambia, newspaper archives, museums and university libraries.
- A newspaper or magazine article of the time describing what people wore.
- A book or academic study (for example Karen Tranberg Hansen's work on salaula).
- A recorded interview or family photo with a name, date and place, and permission to use it. Family photos are valuable: one counts as one source, so pair it with another.

Two independent sources per point. Write them in your template under "Clothing sources". If you can find only one, say so: the look can still be reviewed, and it will be marked "hold" until a second source is found.

## 8. Test your look before you send it

You need the game folder and any computer with Python 3 (or any other simple local web server). Nothing needs installing.

1. Measure the file with `measure.js` above. Check triangles, materials, size, joints (80) and animations (0).
2. Copy `your-id.glb` and `your-id.jpg` into `play/assets/characters/`.
3. Add your entry to `play/assets/characters/looks.json` (section 5). Keep the JSON valid: a comma between entries, no comma after the last one.
4. In the `play` folder, run `python3 -m http.server 8000`, then open `http://localhost:8000/index.html` in Chrome.
5. Press Play, and pick your look in the character maker. Check that: it stands on the ground (not floating or sunk), it faces the same way as the other looks, the idle and walk play without arms or legs twisting, clothes do not poke through the body when walking, and the thumbnail matches.
6. To see it walk in a crowd, add its id to one line of `play/content/eras/eras.txt` and replay that era. Remove it again afterwards unless you are proposing that change.
7. Open Chrome's developer tools (F12), Console tab: there should be no red errors.
8. Run `node tools/check-content.js` from the game folder. It should say "All good".
9. For a phone check: in Chrome's developer tools, use the device toolbar at 360 x 800, or open the page from a phone on the same Wi-Fi using your computer's address (for example `http://192.168.1.20:8000`).

Then fill in the template and send the pack (GLB, JPG, template) for review.
