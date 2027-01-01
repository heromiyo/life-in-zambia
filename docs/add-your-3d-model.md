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

The game needs your person to stand, walk, talk and cheer (and sit, if you can).

- **Your own movements:** name your actions `idle`, `walk`, `talk`, `cheer` and `sit`. Any rig works, such as Rigify or your own. Make the movements yourself or use free ones that may be shared as files. Mixamo's may not. The walk can move forward; the game keeps it in place.
- **The game's shared movements:** if your skeleton uses the same bone names as the built-in people (Microsoft Rocketbox, bones named `Bip01 ...`), you can skip movements and set `body: man` or `body: woman`.

## 3. Drop it in

1. Put the file in `play/assets/characters/contrib/`, named in lowercase words joined by hyphens: `mama-chanda.glb`.
2. Make `play/content/characters/mama-chanda.character`:

```
name: Mama Chanda
model: assets/characters/contrib/mama-chanda.glb
body: woman
made-up: yes
era: 1980-2026
about: Sells tomatoes at Soweto Market and knows everyone's business.
licence: CC BY 4.0
credit: Your name
```

The licence must let everyone use it and pass the file on: CC0, CC BY 4.0, CC BY-SA 4.0 or MIT. Characters from Mixamo, MetaHuman or a paid asset store don't allow that. Make only made-up people: no real person's face or likeness without their written permission.

## 4. See it

Run a local server in `play/` (`python3 -m http.server 8000`) and open:

http://localhost:8000/?character=mama-chanda

Your person appears on the street by the market and goes through standing, walking, talking, cheering and sitting. Put the role in a scene's `cast:` line to use them in a story.

## 5. Check it

```
node tools/check-model.js play/assets/characters/contrib/mama-chanda.glb
node tools/check-content.js
```

Both tell you in plain English what to fix. Then open a pull request. GitHub runs the same checks.

## Props and buildings

The same path is coming for props, buildings and era clothing. Until then, describe what you would like to make in an issue, and we will agree the size and style first.
