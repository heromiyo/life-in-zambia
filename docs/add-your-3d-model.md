# Add your 3D model in 5 minutes

You made a person in Blender, Maya or anything else. Here is how to see them walking in Lusaka, with no code.

## 1. Export from Blender

File > Export > glTF 2.0, then set:

- **Format:** glTF Binary (.glb)
- **Include:** Selected Objects only (select the body, the clothes and the armature)
- **Transform:** +Y Up ticked
- **Data > Mesh:** Apply Modifiers ticked. Untick Normals only if the file is too big.
- **Data > Armature:** Export Deformation Bones Only ticked
- **Animation:** ticked, with Actions (NLA strips or actions) exported

Keep it light for cheap phones: under 10,000 triangles (8,000 is better), textures 1024 pixels or smaller, 3 materials or fewer, under 1 MB.

## 2. Movements

You don't need to make any. If your person has a standard skeleton, the game teaches them to stand, walk, talk, cheer and sit by itself.

- **Skeletons it knows:** Mixamo, Blender's Rigify, Unreal, Unity, Godot, VRM, and the built-in people (`Bip01 ...`). Other rigs work too when the bones have plain names, like `LeftUpperArm`.
- **Any size, any direction:** centimetres or metres, facing forward or backward. The game puts it right.
- **Body:** set `body: man` or `body: woman` to pick which walk they learn.
- **Your own movements:** if you have some, name the actions `idle`, `walk`, `talk`, `cheer` and `sit`. Yours are used, and the game fills in the rest.

## 3. Drop it in

**As a pack (best for sending it to us).** `node tools/new-pack.js character "Mama Chanda"` makes the folder `play/packs/mama-chanda/`. Save your file in it as `model.glb`, fill in `pack.txt`, and skip to step 4. A thing works the same way with `prop`, and is seen at `?prop=`. [The pack guide](../play/packs/README.md) has the rest.

**As part of the game itself:**

1. Put the file in `play/assets/characters/contrib/`, named in lowercase words joined by hyphens: `mama-chanda.glb`.
2. Make `play/content/characters/mama-chanda.character`:

```
name: Mama Chanda
model: assets/characters/contrib/mama-chanda.glb
picture: assets/characters/contrib/mama-chanda.webp
body: woman
made-up: yes
era: 1980-2026
about: Sells tomatoes at Soweto Market and knows everyone's business.
licence: CC BY 4.0
credit: Your name
```

The licence must let everyone use it and pass the file on: CC0, CC BY 4.0, CC BY-SA 4.0 or MIT. Ready-made characters and movements from Mixamo, MetaHuman or a paid asset store don't allow that. Make only made-up people: no real person's face or likeness without their written permission.

## 4. See it

Run a local server in `play/` (`python3 -m http.server 8000`) and open:

http://localhost:8000/?character=mama-chanda

Your person appears on the street by the market and goes through standing, walking, talking, cheering and sitting. Press **Save its picture** and put the file next to your model: that is the `picture:` line. Most phones play in pictures, not 3D, so the picture is how most people will meet your person. Put the role in a scene's `cast:` line to use them in a story.

## 5. Check it

```
node tools/check-model.js play/assets/characters/contrib/mama-chanda.glb
node tools/check-content.js
```

Both tell you in plain English what to fix. Then open a pull request. GitHub runs the same checks.

## Things for the street

A brazier, a market table, a radio, a bicycle: the same path, without a skeleton.

1. Put the file in `play/assets/props/`, for example `mbaula.glb`. Keep it under 4,000 triangles (2,000 is better), 300 KB, 2 materials and textures of 512 pixels.
2. Make `play/content/props/mbaula.prop`:

```
name: Mbaula, the charcoal brazier
model: assets/props/mbaula.glb
picture: assets/props/mbaula.webp
height: 0.39
where: beside
era: 1964-2026
licence: CC0
credit: Your name
about: A metal brazier with charcoal burning in it.
```

- **height:** its real height in metres. The game scales it to this.
- **where:** `beside` the people, `behind` them, or in `front`.
- **era:** the years it was in use. A scene outside those years can't use it.

3. See it at http://localhost:8000/?prop=mbaula and press **Save its picture**.
4. Add it to a scene: `props: mbaula`.

No real brand names or logos.

### No 3D program? Describe it

[Bob](https://github.com/bndrwe/bob) builds small objects from a short text script, and an AI can write the script for you. The four things in `play/assets/props/` were made this way; their scripts are in `tools/props/`. To make one again:

```
bob eval --merge --out play/assets/props/mbaula.glb tools/props/mbaula.pipe
```

It is good for things and buildings. Faces come out rough, so people are still best made by an artist.

Whole buildings are not ready for this path yet. Describe yours in an issue and we will agree the size and style first.
