# Credits and third-party licences

The MIT licence in `LICENSE` covers the code, stories and art made for Life in Zambia. It does not cover the work below, which keeps its own licence. If you reuse any of it, follow that licence.

## Photos (Wikimedia Commons)

Photos are shown in the game with the author and licence under each one. All are resized for phones and some are cropped. A crop of a CC BY-SA photo is shared under the same CC BY-SA licence.

| File | Source | Author | Licence |
|---|---|---|---|
| `play/content/photos/kaunda1970.jpg` | [Bundesarchiv B 145 Bild-F031748-0006, Frankfurt-Main, Kenneth Kaunda bei Hoechst](https://commons.wikimedia.org/wiki/File:Bundesarchiv_B_145_Bild-F031748-0006%2C_Frankfurt-Main%2C_Kenneth_Kaunda_bei_Hoechst.jpg) | Detlef Gräfingholt, Bundesarchiv | [CC BY-SA 3.0 DE](https://creativecommons.org/licenses/by-sa/3.0/de/) |
| `play/content/photos/kaunda1977.jpg` | [President Kaunda van Zambia in ons land vlnr Kaunda Den Uyl , Van der Stoel, Bes](https://commons.wikimedia.org/wiki/File:President_Kaunda_van_Zambia_in_ons_land_vlnr_Kaunda_Den_Uyl_%2C_Van_der_Stoel%2C_Bestanddeelnr_929-2268.jpg) | Rob Croes, Anefo (Nationaal Archief) | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `play/content/photos/kaunda1986.jpg` | [Kaunda1986.jpg](https://commons.wikimedia.org/wiki/File:Kaunda1986.jpg) | Roland Gerrits, Anefo (Nationaal Archief) | [CC0](https://creativecommons.org/publicdomain/zero/1.0/) |
| `play/content/photos/tazara.jpg` | [TAZARA train from Lusaka to Dar es Salaam.jpg](https://commons.wikimedia.org/wiki/File:TAZARA_train_from_Lusaka_to_Dar_es_Salaam.jpg) | Davidktorza | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `play/content/photos/downtown.jpg` | [Downtown Lusaka.JPG](https://commons.wikimedia.org/wiki/File:Downtown_Lusaka.JPG) | Matthew Grollnek | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `play/content/photos/cairo2010.jpg` | [2010 Cairo Road Lusaka Zambia 4973669840.jpg](https://commons.wikimedia.org/wiki/File:2010_Cairo_Road_Lusaka_Zambia_4973669840.jpg) | Shaun Metcalfe | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| `play/content/photos/lusaka2002.jpg` | [ZM Lusaka 0202 004 (17078347728).jpg](https://commons.wikimedia.org/wiki/File:ZM_Lusaka_0202_004_%2817078347728%29.jpg) | Diego Tirira | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) |
| `play/content/photos/chilenje394.jpg` | [Chilenje House 394 Eingangstafel.jpg](https://commons.wikimedia.org/wiki/File:Chilenje_House_394_Eingangstafel.jpg) | Mutinondo | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) (cropped) |

## Characters

- **Microsoft Rocketbox avatars** (Male_Adult_12, Male_Adult_04, Business_Male_05, Sports_Male_03, Construction_Male_03, Male_Adult_18, Business_Female_01, Pilot_Female_02, Female_Party_02, Medical_Female_01, Female_Adult_03, Business_Male_01), converted to GLB for phones by `tools/avatars.py`. MIT licence, copyright (c) 2020 Microsoft. The full licence is in `play/assets/characters/LICENSE-Rocketbox.md`. Source: https://github.com/microsoft/Microsoft-Rocketbox
- **KayKit Character Animations** by Kay Lousberg: the names of the movements and the packing in `tools/bake.py`. CC0. https://kaylousberg.itch.io/kaykit-character-animations

## Voice

- The recordings in `play/assets/voice/` were made for this game with **Kokoro-82M** by hexgrad (Apache License 2.0, https://huggingface.co/hexgrad/Kokoro-82M), run through kokoro-onnx (MIT) and misaki (Apache 2.0) by `tools/voice/make-voice.py`, with its voice `af_heart`. The voice is made by a computer and it is not Zambian. How each Zambian name is said is in `tools/voice/say.txt`, and anybody can correct it. The model and those programs are not in this repository.

## City models

- `play/assets/street/street-buildings.bin` packs low-poly models from https://github.com/mintdotgg/free-low-poly-models (Kenney, Quaternius and others). CC0. Packed by `tools/bake.py`.

## Things on the street

- The brazier, market table, mealie meal bag and drum in `play/assets/props/` are our own, shared as CC0. They were built with **Bob** by bndrwe from the scripts in `tools/props/`. The program itself is not in the game. https://github.com/bndrwe/bob

## Packs

Each folder in `play/packs/` names its maker and licence in its own `pack.txt`.

## Ideas we learned from

- **Humanoit** by azakhary (MIT): the idea of one list of bone names for each 3D tool, in `play/engine/people/fit-moves.js`. None of its code, bodies or textures are in the game. https://github.com/azakhary/humanoit
- **Game-Anything** by HKUDS (MIT): the way of testing with players that choose at random, in `tools/playtest.cjs`. None of its code is in the game. https://github.com/HKUDS/Game-Anything

## Code libraries

- **three.js** r128 (`three.min.js`, `GLTFLoader.js` and `SkeletonUtils.js` in `play/vendor/three/`). MIT licence, copyright 2010-2021 three.js authors. The full licence is in `play/vendor/three/LICENSE-three.md`. https://github.com/mrdoob/three.js
- **meshoptimizer** decoder (at the end of `play/vendor/three/GLTFLoader.js`). MIT licence, copyright 2016-2026 Arseny Kapoulkine. The full licence is in `play/vendor/three/LICENSE-meshoptimizer.md`.
- **meshoptimizer** 1.3 decoder (`play/vendor/meshoptimizer/meshopt-decoder.js`), which opens the packed character files. MIT licence, copyright 2016-2026 Arseny Kapoulkine. The full licence is in `play/vendor/meshoptimizer/LICENSE.md`.
- **Blood** language (compiles `rules/` to `play/engine/life/life-rules.wasm`, `graphics-rules/` to `play/engine/graphics/graphics-rules.wasm`, and the live simulation to `play/engine/world/world-sim.wasm`). The compiler is not included here. https://blood-lang.org

## Fonts

- Anton, Nunito Sans and Rowdies, stored in `play/assets/fonts/`. SIL Open Font License 1.1. The full licence and copyright lines are in `play/assets/fonts/LICENSE.txt`.

## Facts

Every fact on screen links to where it was published. The research notes in `research/` list each source. The facts are summaries in our own words; the publications they come from belong to their publishers.
