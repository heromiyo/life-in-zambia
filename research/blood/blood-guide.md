# Blood for Life in Zambia: a practical guide for the build

Written 1 Jan 2027 for the "Build a playable Life in Zambia street" work. Research only: no game code or repo was changed.

## How sure is each claim

- **[read]** I read it in Blood's own source at commit `6e6a812` (1 Jan 2027, v0.0.30 era): docs, the official agent skill, `std/` source and upstream tests.
- **[measured by them]** A number an outside repo published from its own measurements. I did not rerun it.
- **[not compiled]** Snippets in `snippets/` follow upstream-tested forms line by line, but this session had no Blood compiler. Run `blood check && blood test` in `research/blood/snippets/` before copying. The compiler is not installed here, and I did not install one.
- **[post]** From an X post, read only. Claims are the author's.

## 1. Facts to pin first

- Latest release: **0.0.30** (Blood launched 22 Dec 2026; twelve releases since, 0.0.19 to 0.0.30). Early pre-alpha, no backward compatibility before 1.0. Crypto and TLS unaudited. [read: `releases/v0.0.30.md`]
- `game/rules/package.blood` **does not pin a compiler**, and no note says which version built `life-rules.wasm`. Add `toolchain: "0.0.30"` to the root `package.blood` (no `v`). `blood` then switches versions itself, and `blood rewrite --to X.Y.Z` migrates code on upgrade. [read: `docs/guide/packages.md`, `upgrading.md`]
- `package.blood` also has **no `caps`**. Omitted means "all host access" for a local package. The rules need none: add `caps: []` so the compiler refuses any file, clock, network or random access in the rules. [read: `docs/guide/packages.md`]
- The official agent skill is `skills/blood/SKILL.md` in the Blood repo, with `references/` and `examples/`. `blood guide` and `blood guide std` give the same offline. After every edit: `blood check`, `blood test`, then `blood lint`. [read]

## 2. The findings that matter most for the build

1. **Blood "effects" are capability services, not algebraic effects.** `needs { S }` / `provide { L }` wire outside services (clock, storage, logging) and let tests swap them. There are no resumable effect handlers. Closures that carry `needs` cannot be stored. So player actions should be **plain data** (`enum Action`, logged, replayed), and services only for the outside world. See section 6. [read: `docs/guide/effects.md`]
2. **A trap kills the Wasm instance.** After a trap, framed exports, `blood_alloc` and `blood_free` refuse re-entry, and the docs say to discard the instance. `life.js` never checks for this: one out-of-range index and every later `act()` silently fails. Catch the thrown `RuntimeError`, re-instantiate, reload the last good save. [read: `docs/guide/ffi.md`, WebAssembly section]
3. **`life_act` and the other exports don't check the slice length.** `life_start` does (`s.len() < LEN` returns -8), but `life_act`, `life_fare`, `life_price` and friends index `s[...]` directly, so a short array traps (finding 2). Add the same check to each export. [read: `game/rules/wasm.blood`]
4. **Keep every replayed number an integer.** Rules that the server replays should use integers or fixed point; floats are fine for drawing, crowds and bots. The current rules already do this (all `i32`). Keep it that way as the crowd and visuals grow. [measured by them: maskdotdev/rend `docs/frontier.md` rule 2; Blood's overflow checks trap rather than wrap, so integer rules fail loudly]
5. **Randomness: derive, don't store.** `std.rand.splitmix_word(seed, k)` is a pure function. Random events as `f(seed, tick, salt)` replay identically on browser and server with no RNG state in the save. `std.rand.Rng` is also pure if you do keep state. [read: `std/rand.blood`]
6. **SoA crowds are real and simple.** `@derive(std.SoA)` on a struct gives `T.SoA` with one column per field, `push`, `swap_remove`, `view_of_mut()` for in-place column loops, and `get_view`/`iter` with no cloning. Columns are sealed to the struct's namespace; other code goes through views. Limits: no enums, no empty or `linear` structs, no field `@align`, no borrowed fields. [read: `std/soa.blood`, `std/soa_tests.blood`]
7. **The proven browser bridge: Blood fills flat buffers, JS only draws.** Three shipped Blood browser games (Longtail, Bloodrush Skyward, Brian Oliver's Contra-like with Three.js) use the same shape: JS allocates `Float32Array`s once, Blood writes instance data (transforms, colours) and an event list into them, JS uploads to the GPU. One JS file alone knows Blood's memory and field order. This fits "scene rebuilt from state" directly, with a three.js `InstancedMesh` per character look. Section 8.
8. **`@derive(std.Draw)` + `std.Tape` tests beat the hand LCG in `rules_test.blood`.** A test `(seed: u64, mut t: std.Tape)` can draw whole `Action` values, runs seeds 0-7 by default, gives a replay token on failure, and **shrinks** a failing action log to the shortest one. `pkg/verify` adds model checking (`verify.Model`: `init`, `actions`, `step`, `check`) that explores every reachable state. [read: `docs/guide/testing.md`, `std/draw_tests.blood`, `pkg/ratelimit/model_tests.blood`]
9. **Smaller first load:** blood-web builds its islands with `--opt z --lto full` (size-optimised, link-time). Today's build uses `--release`. Try `blood build zed --target wasm32-unknown-unknown --emit cdylib --opt z --lto full -o life-rules.wasm` and compare (29.7 KB now). [read: anomalyco/blood-web README, measured sizes table; `--lto` needs a release build]
10. **The JS tables `OP`, `SLOT`, `WHY` in `life.js` duplicate Blood constants by hand.** Longtail has the same risk and keeps all of it in one file with a comment. Better: export `life_slot_count()`-style getters, or a Blood test that reads a generated `slots.json` and fails on drift. Old saves depend on slot numbers never moving, so a drift test is cheap insurance. [read: `life.js`; WarFox/longtail `web/engine.js`]
11. **We can animate the world the way blood-lang.org's fluid demo does.** Its source is in the Blood repo (MIT): 2,048 particles with 5 drawn grains each, a neighbour grid, frames only while visible, an adaptive budget that drops to 3/4 when frames run slow, and click-to-splash, hold-to-pull input. Section 8b turns it into a pattern for our crowds, particles and agents.
12. **For lifelike people, Vespera Engine already does much of this:** Blood Wasm sim plus WebGL2, villagers with daily routines and lines, and CC0 skinned characters from Quaternius with 10 animation clips. Our own avatars are already Quaternius-style files (`looks.json` lists `Male_Adult_12`, `Business_Male_05` and similar), so the missing part is animation and behaviour, not models. Section 11.

## 3. Blood idioms you will hit on day one

From the official skill's "Write this / Not" table [read]:

| Write | Not |
|---|---|
| `let i: u64 = 0` (locals are mutable) | `let mut` (rejected) |
| `fn f(mut s: [i32])`, called `f(mut s)`; `move x` to hand over | bare `f(s)` for a mutable param |
| `x.to_u64()`, `x.to_i32()` | `as` casts (none exist) |
| `.Some(x)`, `.None`, `if x is .Some(v)`, `let .Some(v) = x else { return }` | bare `Some(x)` |
| `loop (i: u64 = 0) { ... continue(i + 1) }` | `recur` (keyword) |
| `fn f(x: T) -> U needs { S } fails { E }` | `needs` before `->` |
| `xs.filter { x => x.ok }` | `\|x\|` closures (still parse) |
| `"hi $name ${n + 1}"`, `s.push(t)` | `+` on strings |
| `@derive(Copy, Eq, Show)`; `.clone()` is built in | `@derive(Clone)` (refused) |
| `//` and `///` comments | `/* */` (refused) |

Other traps [read: `references/traps.md`, `docs/guide/traps.md`]:

- `+ - *` and shifts are checked in **every** build mode and trap on overflow. `@overflow(wrap)` on a function for hashes/LCGs. Integer `to_*()` conversions wrap silently (`(-4).to_u64()` is huge): clamp first.
- `v[i]` traps out of range; `v.get_view(i)` gives an `Option`.
- `Map`/`Set` use an unseeded hash: fine for game data, use `std.SecureMap` for keys players control (the MCP contribution server).
- No `dyn`, no associated types, no generic trait methods: use an `enum`, `<T: Trait>`, or a `service` + `layer`.
- `dbg(expr)` prints nothing on Wasm and in release builds.
- `test "..."` names share the function namespace: don't name a test like a function.

## 4. Game state: typed struct or flat `[i32]`

Today the save is a flat `[i32; 128]` with named slot constants, and ops are magic numbers. That is a sound wire and save format: JS and the server pass one array, and old saves survive as long as slots never move.

What rend measured for 1,024 actors [measured by them, rend `docs/frontier.md`]:

| Style | Native | Wasm |
|---|---|---|
| Typed `@repr(C)` world struct, updated in place | 0.93 µs | 1.54 µs |
| Same rules on a hand-indexed `[u32]` | 2.29 µs | 1.80 µs |
| Typed, copying each actor out and back | | 2.81 µs |

So in Wasm the gain from a typed world is modest, and copying is what costs. My recommendation:

- **Keep `[i32]` as the save and wire format.** It is what the server replays.
- **Decode once at the export edge into typed values** (`enum Action`, a `Life` struct or typed accessors), and keep refusal reasons as an `enum` with a `code()` that returns today's numbers. The compiler then checks every `match` covers every action. Brian Oliver [post] said going from one player to two, "the compiler flagged whatever still expected just one". That is the benefit.
- `@repr(C)` structs can cross the Wasm boundary by pointer (`mut s: S` is `S *`; flat structs only), and `--emit-header` writes the C layout, which gives tools real field names. [read: `docs/guide/ffi.md`]

Snippet: `snippets/snippets.blood` blocks 1 to 3 and 9 (`decode`, `Life`, `Refused.code`, a length-checked `act`). [not compiled]

## 5. Deterministic replay

What makes replay hold in Blood [read unless marked]:

- Pure functions with no `needs` cannot touch clock, disk, network or entropy. With `caps: []` on the rules package the compiler enforces it.
- `std.rand` is SplitMix64 and pure; the docs say the same seed gives the same draws in the interpreter and natively. For events, use `splitmix_word(seed, tick * K + salt)` (block 4).
- Integers only in replayed state (finding 4). Float-to-int conversions saturate and NaN gives 0, so even accidental float use won't trap, but it can differ.
- One log entry per action, `(op, a, b)` triples, is already how `life.js` works. Keep the log canonical: integers only, fixed order.
- Rend adds [measured by them, `docs/verification.md`]: checkpoint every few seconds and test each checkpoint against a replay from the start; on a mismatch, find the first differing tick; replay with no live credentials or network. Recordings "replay under the rules that made them": keep old `life-rules.wasm` versions addressable by hash so old logs still verify after a rules change.
- Bloodrush's pattern [read: README]: "game logic reads input and returns commands; the engine applies them on a fixed tick and rolls the whole tick back if one fails." Our `act()` returning a negative code and changing nothing is the same idea. The "wild numbers are refused" test already guards it.

## 6. Effects: what `needs` and `provide` really do

[read: `docs/guide/effects.md`, `references/language.md`]

- A `service` is an interface; a `layer` implements it; `provide { Layer } { ... }` wires it at `main` or in a test. `service S default L` lets `main` skip the `provide`.
- Callbacks passed inline inherit the caller's services. Stored `fn(...)` values carry none (`second_class_closure`).
- Tests swap layers: `provide { std.sys.Clock.Fixed } { ... }`, `std.sys.MemFs` for files, `std.sys.Stdio.Capture`.
- Traits and `impl` blocks are pure: no `needs` there.

For the game this means:

- **Player actions: data, not effects.** `enum Action` + a pure `step(mut life, action)`. This is what the approved realtime loop already is ("choices are logged actions, rules compute new state, scene rebuilt").
- **Services for the edges only**, and mostly in the server and tools, not the browser rules: a `Chronicle` (telemetry) service with a silent default layer (block 10), the contribution server's storage (`std.sys.Fs` in production, `std.sys.MemFs` in tests), the clock (`std.sys.Clock.Fixed` in tests).
- Nothing in the browser rules module should need a service. If it does, the replay is no longer a pure function of the log.

## 7. `@derive` for the scene, character and choice schema

[read: `references/language.md` "Derives", `docs/style.md`]

Available derives: `Copy, Eq, Ord, Hash, Show, Default, std.Json, std.JsonSchema, std.SoA, std.Draw, bind.Pack, cli.Command, abi.C`.

- `@derive(std.Json)` gives `std.json.encode(v)` and `std.json.decode<T>(text)`; field options like `@std.Json(omit_empty)` and `rename`. Use it where scene data crosses to JS or the contribution server as JSON.
- `@derive(std.JsonSchema)` gives `T.json_schema()`: one source of truth for the MCP contribution server's submission format, generated from the same Blood types the validator uses.
- `@derive(bind.Pack)` is the project's binary codec (`v.pack(mut out)`, `bind.Pack.unpack`): useful if scene packs get big.
- `@derive(std.Draw)` lets tests generate random scenes and choices (finding 8).
- Custom derives: `@deriver(f)` + `quote { .. }` is how `std.SoA` itself is written. A `Scene` deriver that emits validators is possible, but I found no user-facing guide for writing derivers. Treat it as advanced. [read: `std/soa.blood` header]
- `.scene` and `.character` are custom text formats today. The simplest path: keep them, parse them in the validator, and build typed Blood values with `@derive(Eq, Show, std.Json, std.JsonSchema)`. The validator rule "choices change personal life, never history" becomes a type rule: a `Choice` type whose effect variants can only name personal slots.

## 8. Wasm and JavaScript interop

[read: `docs/guide/ffi.md`, `docs/targets.md`, `references/language.md`]

- Build: `--target wasm32-unknown-unknown --emit cdylib`. Single thread (`Tasks.width() == 1`). SIMD128 on by default. Needs `wasm-ld` (Clang 19+ per rend).
- Slices cross as two arguments `(ptr, len)`: `life.js` already does this right. `(NULL, n > 0)` traps.
- `u64` crosses as `BigInt`; `u32` needs `x >>> 0`; `bool` must be 0 or 1 (anything else traps).
- Scratch memory: `e.blood_alloc(n, 16) >>> 0` (0 means failed; reused memory is not zeroed), free with `e.blood_free(p, n)`. 0.0.30 takes **two** arguments; build-on-blood's skill shows three (harmless extra argument, but stale).
- Call `__wasm_call_ctors()` once if exported (`life.js` does).
- Re-create typed-array views after any call that can grow memory (`life.js` does, via `view()` each time).
- **After a trap, throw away the instance** (finding 2).
- No mutable globals in exports: pass state in (`mut s: [i32]`, today's choice), or keep it in a `std.hot` box behind a `u64` handle. On freestanding Wasm that table has 1,024 slots and handles are deterministic, not secret.

### The draw-buffer pattern (three shipped games)

[read: WarFox/longtail `web/engine.js` and README; nodetool-ai/bloodrush `platforms/web3d/README.md`]

- JS allocates every buffer once: state, scratch, instances, events.
- Blood's `step` advances one fixed tick; a separate `events(out)` writes `(kind, value)` pairs for sounds and UI ("gem", "hit").
- `draw(...)` fills an instance stream (Bloodrush: 20 floats per instance after 44 camera and sun floats; Longtail: per-mesh instances and skin buffers). JS hands that straight to WebGL. For three.js, write into an `InstancedMesh.instanceMatrix` array per character look and set `needsUpdate`.
- Cosmetic exports are marked "never changes the rules" (Longtail's `festive`, `skin`, `crown`). Same idea for our clothing and era looks: drawing inputs, never rules inputs.
- Snippet: block 8, `guide_crowd_step` fills a `[f32]` with four floats per walker from JS-owned columns. [not compiled]

### Vertical share clip

Santa vs Everybody (Blood + Wasm) records the knockout and best run as upright phone videos in the browser with `canvas.captureStream(30)` + `MediaRecorder`, picking the first supported of `video/mp4;codecs=avc1...`, `video/mp4`, `video/webm;codecs=vp9,opus`, `video/webm`, at 8 Mbps, then offers a `File` to share. Nothing leaves the device. [read: nathanqueme/santa-vs-everybody `web/replay.js`] This fits "nothing stored" and the midnight share card.

## 8b. The blood-lang.org fluid demo, and how to animate our world the same way

The blood-lang.org demo can animate the world too, and its source is public (MIT) in the Blood repo. [read: `site/app/ex_finale.blood` (579 lines), `ex_finale_ink.blood` (429), `ex_finale_art.blood` (154); blood-web `pkg/web/gpu.blood`, `js/blood-gpu.js`]

### What it is

- A 2D particle fluid ("double density relaxation", the SPH-style method that holds a surface together with negative pressure), written in plain Blood and compiled into the site's one `page.wasm`.
- **2,048 fluid particles** (1,024 when the canvas is under 570 px wide). Each carries **5 "grains"** that are what you actually see, so about **10,240 points** drawn per frame. 64 "spray" particles orbit separately.
- A **224 x 104 RGBA surface texture**, rebuilt every frame from a density field, gives the glossy red skin; the grains add the fine dots. The screenshot's "1,704 particles" is the adaptive budget at work (below).

### The frame loop

1. Blood asks the browser for one animation frame (`cmds.raf(...)`) only when the canvas is visible, the tab is not hidden, and the player has not asked for reduced motion. No frame is requested otherwise, so an off-screen world costs nothing.
2. On each frame event Blood clamps the elapsed time (0 to 100 ms), turns it into a step `dt = min(0.7, ms * 0.033)`, and runs: **flow** (neighbour grid, pressure, viscosity, hand force, drift), **carry** (grains follow their particle), **surface** (density field to texture), **pack** (grains into a 32-byte-per-point vertex buffer).
3. It then writes one **BWGL command buffer**: on the first frame, compile the shaders, create the texture and vertex buffer; on every frame, `update_texture_rgba`, `update_buffer`, uniforms, a full-screen draw for the surface, then `draw_arrays(POINTS, 0, count * 5)`.
4. `cmds.gpu_bytes("#cv-finale", bytes)` hands that buffer to blood-web's `blood-gpu.js`, which reads the opcodes and makes the real WebGL2 calls (`bufferSubData`, `texSubImage2D`, `drawArrays`, and `drawArraysInstanced` with `vertexAttribDivisor` for instancing).
5. It requests the next frame.

So the "sharing" between Blood and WebGL2 is a **copy per frame of one small binary buffer**, not live shared views: about 10,240 x 32 bytes of points plus a 93 KB texture. That is cheap at this size and very robust (no stale views after memory growth).

### Input

- Pointer events arrive as messages: `Enter`, `Move`, `Down`, `Up`, `Cancel`, `Lost`, `Blur`, plus keys.
- **Click:** `Down` applies a radial splash at the pointer (`force 18`, falloff over 150 px) and captures the pointer.
- **Hold:** after **200 ms** held, the hand switches from "push" to "pull" and drags the fluid. Pointer movement is summed into a hand velocity clamped to +/-40 per frame, then reset each frame.
- Everything defensive: the hand position is clamped to the box, and any non-finite number (`x - x != 0`) skips the step instead of poisoning the simulation. Blur or lost capture releases the hand.
- When idle, the "hand" follows the site's music beat, so the blob dances without a player.

### The adaptive budget (why it stays smooth on weak laptops)

Every frame it times itself. A frame is "missed" if it took over 20 ms, or the simulation took over 10 ms (`std.perf.now_ns()`). Every 30 frames, if more than 7 were missed, the target count drops to three quarters (never below 512), and particles fade out 4 per frame so nothing pops. Snippet block 12 is that logic as a reusable `Budget`. [not compiled]

### The reusable pattern for our particles, crowds and agents

| Piece | Fluid demo | Life in Zambia |
|---|---|---|
| Who owns the state | Blood, in `Vec`s of small `@derive(Copy)` structs | Blood, for crowds, dust, rain, market stalls, the Independence night fireworks, the 2024 dark-hours flicker |
| Neighbour search | One `heads[cell]` array plus a `next` index in each particle, rebuilt each frame | The same for crowd spacing, queues (1986 mealie-meal queue), people gathering round a radio. Snippet block 11 |
| Per-frame work | fixed order: forces, move, derived visuals, pack | `crowd_step` then `pack_instances` |
| What crosses to JS | one packed byte buffer per frame | a `Float32Array` of instance transforms per character look (three.js `InstancedMesh.instanceMatrix`) and one for particles (`THREE.Points`) |
| Frame scheduling | only while visible, not reduced-motion | same: pause the street when the tab is hidden, and honour "reduce motion" |
| Budget | 30-frame window, drop to 3/4 | same `Budget`, with a per-device floor (phones smaller) |
| Input | splash on click, pull on hold | tap to call a person, hold to gather the crowd; input becomes a logged `Action` only if it changes the life |

Two rules keep this compatible with the rest of the game:

1. **Visual simulation is not replayed state.** Crowds, fluid and particles may use floats and the frame clock. They never write to the saved life. The rules module stays integer-only and service-free (finding 4).
2. **Two paths to the GPU, pick per feature.** Our game draws with three.js, so the simplest path is Blood writing `Float32Array` instance data that three.js uploads (the Longtail and Vespera shape). The blood-web BWGL path (Blood emits the WebGL2 commands itself) is what the fluid demo uses, and suits a self-contained effect on its own `<canvas>` layered over or under the three.js scene, for example a fluid or smoke layer on the title or the midnight share card. Porting the fluid demo itself is feasible: it is MIT, about 1,160 lines, and depends only on blood-web's `web.Cmds` and `web.GpuBuf`.

Vespera Engine (below) is the closest full example of this split at game scale: Blood simulation in Wasm ("the brain"), a raw WebGL2 renderer ("the retina"), typed buffers in Wasm memory, 18 villagers, and a Blood tick of **0.1 to 0.2 ms** with 6,029 props. [measured by them]

## 9. Testing patterns

- `test "name" (seed: u64, mut t: std.Tape) { ... }`: runs seeds 0-7, `t.pick(n)`, `t.draw<Action>()` with `@derive(std.Draw)`, prints a `bt1_` replay token on failure, shrinks. Replay with `blood test --replay TOKEN`. [read]
- `blood test --fuzz 30s` searches longer; `--seeds 0:1000` sweeps.
- `pkg/verify`: `verify.property`, and `verify.Model<S, A>` with `init`/`actions`/`step`/`check` + `verify.spec(...).explore(...)` for exhaustive small-state checks (e.g. "a chapter pays once", "cash never negative" over every order of 6 actions). Add with `blood pkg add verify --test`. [read: `pkg/ratelimit/model_tests.blood`]
- Put `@budget(max_heap_allocs: 0)` on a test wrapper to prove the hot rules path allocates nothing. [read]
- Rend's playtest idea: thousands of bot runs without drawing, then open one recording in the browser. Our rules already run headless, so a Blood test that plays 1,000 seeded lives and reports the distribution of endings is cheap. [read: rend README]

Snippets: `snippets/snippets_tests.blood`. [not compiled]

## 10. Notes on today's rules code

- Good: flat save with fixed slots, settings copied in at start so the server decides prices, seed-based birth lottery, random-play and replay-equality tests, refusals that change nothing.
- `rules_test.blood` uses `assert(cond)` with parentheses; upstream writes `assert cond`. Both parse today.
- Hand LCG in tests: replace with Tape tests to get shrinking (finding 8).
- Magic op numbers (`op != 26 && op != 27 && op != 28`) and `match op { 6 => 0, ... }` in `mark`: an `enum Action` with a `decode` at the edge removes a class of drift bugs. Blood's own style guide says "enums over int modes".
- Add `caps: []` and `toolchain: "0.0.30"` (section 1); length checks on every export (finding 3).

## 11. Repos and AI skills worth knowing

Read means I opened the README and at least one source or doc file. Listed means I only saw the entry on awesome-blood.

### Official (anomalyco)

| Repo | Good for | Status |
|---|---|---|
| [anomalyco/blood](https://github.com/anomalyco/blood) | Language, `std`, `pkg/` (ui, verify, gpu, motion, noise, audio, image, svg, json, mcp, http...), docs, official skill `skills/blood/` | read |
| [anomalyco/blood-web](https://github.com/anomalyco/blood-web) | Web framework: zero-JS pages, Wasm islands with no host imports, Canvas2D/WebGL2/Web Audio adapters, `--opt z --lto full` sizes, `sync` package | read |
| [anomalyco/bloodshot](https://github.com/anomalyco/bloodshot) | Code-first film studio: deterministic frames, motion graphics, editing. Launch videos and trailers. Has an agent skill `skills/bloodshot/` | read (README) |
| [anomalyco/blood-sound](https://github.com/anomalyco/blood-sound) | Synthesised instruments, foley and voice repair, same seed same WAV, Wasm piano. Agent skill `skills/blood-sound/` | read (README) |
| site/ in the Blood repo | blood-lang.org itself: 13 interactive exhibits compiled to one `page.wasm`, a Blood-built Worker | read |

### AI agent skills

| Skill | What it covers |
|---|---|
| `anomalyco/blood` `skills/blood/SKILL.md` | The one to load before writing Blood. Syntax table, std signatures, CLI, traps. Matches 0.0.30. |
| [build-on-blood/blood-skills](https://github.com/build-on-blood/blood-skills) | Seven community skills. Most relevant: `blood-wasm-build` (builds, reproducible dual builds, Node checks), `blood-capability-gate` (`caps: []` ceilings). Pinned to 0.0.22/0.0.28, so some details are stale (e.g. `blood_free` arity). |
| `bloodshot`, `blood-sound` skills | For the launch video and for synthesised sound, if used. |
| [Sstobo/bloodlathe](https://github.com/Sstobo/bloodlathe) | Agent pipeline: one picture in, rigged and animated 3D character out (`.glb`). Relevant to "characters look bad". Early trial; needs an image generator to draw eight views. Fictional characters only (our rule). Not run. |

### Game engines and games in Blood (patterns to borrow)

| Repo | Look at it for | Status |
|---|---|---|
| [maskdotdev/rend](https://github.com/maskdotdev/rend) | Headless playtests, deterministic replay with evidence, fork a recording at a tick, typed-world measurements, "rules use integers" | read |
| [nodetool-ai/bloodrush](https://github.com/nodetool-ai/bloodrush) | Fixed 60 Hz tick, snapshot/rollback, pure-Blood ECS and physics, Wasm + WebGL2 bridge (Skyward), `docs/BLOOD_NOTES.md` cheat sheet | read |
| [WarFox/longtail](https://github.com/WarFox/longtail) | ~100 KB Wasm 3D browser game; `web/engine.js` is the model for our `life.js`; daily seed; Playwright e2e that refuses cheats | read |
| [nathanqueme/santa-vs-everybody](https://github.com/nathanqueme/santa-vs-everybody) | Procedural fighters, poses, crowd, upright share videos | read |
| [stevepryde/sgl-blood](https://github.com/stevepryde/sgl-blood) | 120k lines: PBR, glTF, IK, spring bones, motion matching, deterministic physics, Wasm + WebGPU | post + listed |
| [yusakman/blood-webgl](https://github.com/yusakman/blood-webgl), `blood-gltf`, `blood-math3d` | WebGL2 bindings, glTF reader, 3D math | cloned, listed |
| [PlayzAe/blood-animate](https://github.com/PlayzAe/blood-animate) | 490 animated UI components, 3D scenes and WGSL shaders with live Wasm previews | read (README) |
| [danjdewhurst/framewake](https://github.com/danjdewhurst/framewake), [NiubeeSoft/NiubeeGame](https://github.com/NiubeeSoft/NiubeeGame), [ilyasakin/blooddoom](https://github.com/ilyasakin/blooddoom) | Deterministic headless 2D engine; deterministic engine; DOOM in the browser | listed |
| [bikinmotion/bloodmotion](https://github.com/bikinmotion/bloodmotion), [regueiroangel/arteria](https://github.com/regueiroangel/arteria) | HTML/CSS/WebGL/GSAP to MP4 with no browser; JSON to MP4. Server-side promo clips | read (README) / listed |

### From hashgraph-online/awesome-blood

[hashgraph-online/awesome-blood](https://github.com/hashgraph-online/awesome-blood) (576 lines) read in full for games, animation, graphics, Wasm, simulation and tooling. The ones that matter most, read means README opened:

| Repo | Why it matters for us | Status |
|---|---|---|
| [sijanstu/vespera-engine](https://github.com/sijanstu/vespera-engine) | **Closest match to our architecture.** Deterministic Blood sim in Wasm, raw WebGL2 renderer, typed buffers, fixed-point Q8 math, SplitMix64, SoA particle pool, 18 villagers with stroll / attention / talk states, contextual lines and formant voices, **CC0 Quaternius skinned characters** (65-joint skinning, 10 animation clips) with a procedural fallback, and a list of CC0 asset sites in `docs/ASSETS.md`. Live demo linked in its README | read |
| [4cecoder/bloodengine](https://github.com/4cecoder/bloodengine) | "Believable people and places": a walkable seaside Rio town, people with faces, hair and clothes who walk, chat, sit and drink; scripts that play the game and take pictures for agents. The best reference for lifelike street crowds. Native Mac and Linux only for now | read |
| [ThreeNativeHQ/threeblood](https://github.com/ThreeNativeHQ/threeblood) | The three.js r188 API ported to Blood on WebGPU (Wasm in the browser). Reports 944 FPS vs three.js 35 FPS in its own stress scene. A possible later path if drawing moves into Blood; needs WebGPU, so older phones fall out | read |
| [SuarezPM/bloodopolis](https://github.com/SuarezPM/bloodopolis) | 1,000 Micropolis cities at once in one tab. Its "mayors" are AI-written programs that Blood's compiler refuses if they ask for network or disk, and that are stopped if they never end. **A proven model for our MCP contribution server**: community logic runs sealed, with `caps: []` and a step budget | read |
| [gitchrisqueen/ai-ant](https://github.com/gitchrisqueen/ai-ant) | Ant colony agents with scent trails in the browser (Wasm). Pattern for crowds that follow trails, e.g. people drifting to a rally or a market | read |
| [FernandoX7/blood-i18n](https://github.com/FernandoX7/blood-i18n) | Plurals, currencies, dates and MessageFormat 2.0, `caps: []`, zero-import Wasm. For kwacha formatting now and local languages later | read |
| [NikanZeyaei/hemoglobird](https://github.com/NikanZeyaei/hemoglobird) | One fixed-step simulation shared by web, desktop and phones | listed |
| [96Ems/SANG](https://github.com/96Ems/SANG), [jonathanperis/fletch](https://github.com/jonathanperis/fletch) | Deterministic fixed-step 2.5D/3D engine with glTF; a native 2D/3D engine | listed |
| [Desarius-Games/Fibrin](https://github.com/Desarius-Games/Fibrin) | UDP transport for real-time multiplayer games | listed |
| [seed-blocks/BloodyMary](https://github.com/seed-blocks/BloodyMary), [tuancookiez-hub/bloodyframes](https://github.com/tuancookiez-hub/bloodyframes) | JSON scene with characters to video; video from code with a browser editor. Candidates for trailers | listed |
| [ilyasakin/bloodywasm-optimizer](https://github.com/ilyasakin/bloodywasm-optimizer) | A wasm-opt-compatible optimiser written in Blood, to shrink the first load further | listed |
| [bkroeze/tigerblood](https://github.com/bkroeze/tigerblood) | TigerStyle rules for Blood plus a deterministic simulation testing tool | listed |
| [anomalyco/blood bench/wasm](https://github.com/anomalyco/blood/blob/dev/bench/wasm/README.md) | Official Blood vs Rust freestanding Wasm size and speed comparison | listed |
| [This Week in Blood](https://blood.njolstad.no) | Weekly roundup of releases and breaking changes, useful while Blood moves this fast | listed |

### Lists and learning

- [build-on-blood/awesome-blood](https://github.com/build-on-blood/awesome-blood): the reviewed community list (700+ lines). [read]
- [build-on-blood/blood-wasm](https://github.com/build-on-blood/blood-wasm): Wasm templates and Node runtime checks (0.0.22). [read]
- [MLgentDev/blood-guide](https://github.com/MLgentDev/blood-guide): searchable web edition of `blood guide`. [cloned]
- [Auhely/blood-by-example](https://github.com/Auhely/blood-by-example): 40 runnable examples. [listed]
- Not Blood, despite the names: JackShort/PsychoEngine (its own language, "Venom"), anomalyco/tear (Rust/TS testing toolkit), NathanFlurry/myaku (a Blood fork with an async runtime; no use on single-thread Wasm).

## 12. What I could not verify

- I compiled nothing. No Blood compiler in this session, and I did not install one. Every snippet is [not compiled]; with the compiler installed, run `blood check && blood test` in `research/blood/snippets/` in one step. The snippets package pins `toolchain: "0.0.30"`: if the build uses another version, Blood may offer to download 0.0.30, so change the pin to the build's version instead.
- Which Blood version built today's `life-rules.wasm` (not recorded anywhere I could see).
- Whether `--opt z --lto full` shrinks our 29.7 KB module, and by how much.
- Cross-target float determinism: Blood documents SplitMix64 as identical in interpreter and native, and saturating float conversions, but I found no guarantee that float arithmetic is bit-identical between browser Wasm and a native server. Hence finding 4.
- How to write a custom `@deriver` step by step: only the `std.SoA` source shows it.
- I did not try porting the fluid demo or measure it inside our page; its numbers come from its source code.
- Outside numbers (rend, Bloodrush, Vespera, ThreeBlood, blood-web sizes, X posts) are the authors' own.
