<!-- package-only -->
# Generated art: the default art path

Each game gets its own look, made for it, and every image matches it. The tools carry the craft
(layout, keyable backgrounds, one character model across poses, provenance); the look is yours to find.

## 1. Find this game's own look

Run `npx --no-install ga art bible <dir>`. It writes `design/art-bible.json`; fill every field and run it again
until it passes.

- **Start from the subject's own world, not from a game style.** Ask what its people actually look
  at: the trade's tools and documents, the region's crafts, the era's posters and screens, the
  materials, the light of the place. A tide game might come from enamel harbour signs and wet slate.
  An enzyme game might come from scientific plates and stained glass. `kits/art-recipes/style-space.json`
  lists places to look; you are not limited to it.
- **Be concrete.** Name the medium and the marks it leaves, the shading steps, the line or no line,
  the key light's direction and colour, five to nine palette roles in hex, the camera and horizon,
  where detail goes. "Cute colourful cartoon" fails the check.
- **Do not repeat a shipped look.** The check refuses a palette that mostly matches a showcase game
  or a style pack. Find this subject's colours instead.
- **Aim for the finish of a big-budget game.** That means one motivated key light, a clear value
  hierarchy (the playable thing reads first), materials you can recognise, and calm areas around the
  detail. It does not mean more saturation.

Once the template is in and the art is in the game, show the owner one still, the key art
(step 2 below) or the opening shot, at the style checkpoint
(`ga checkpoint <dir> style --still <image>`). An independent art reviewer's look at the still
beforehand can catch drift from the bible, but it is optional and adds no step.

## 2. Key art first

```bash
npx --no-install ga art prompt <dir> keyart --scene "<the hero, the moment of play, the landmark>"
```

Generate it with your host's image tool from the saved prompt, `design/art-prompts/keyart.txt`.
Paste the prompt exactly. Without an image tool, run `npx --no-install ga art gen <dir> --as keyart --yes`,
which uses the person's own `OPENAI_API_KEY` and costs a paid call. Look at the result. If it is
generic, change the bible, not just the wording, and generate it again. Then add it:

```bash
npx --no-install ga art add <dir> <image> --as keyart --provider <tool>
```

This image is the anchor. Every later image matches it, and the ledger records that link.

## 3. Everything else from recipes

`npx --no-install ga art recipes` lists them: `backdrop` (wide and tall), `cast`, `props`, `buildings`,
`states` and `ui`. Write one line per item, in the order you want the sprites:

```bash
npx --no-install ga art prompt <dir> cast --items cast.txt --name cast-a     # prints the --grid to cut with
npx --no-install ga art add <dir> <sheet.png> --as cast-a --provider <tool> --grid 3x2 --names steer,warn,cheer,...
```

`add` keys out the magenta or transparent background and cuts the sheet into sprites by finding the
figures, not by dividing the canvas evenly. It writes `game/assets/gen/<name>/` and records each
file's prompt. It reports touching figures, missing figures and pink left inside a sprite. Regenerate
the sheet rather than patching it by hand.

Make what the rules need. Typical sets:
- a backdrop per location (wide and tall);
- each character with three or four emotional poses;
- every object the player acts on, in each state the rules can reach;
- interface pieces made from the world's materials.

## 4. Put it in the game

Lay the backdrop full-bleed, then stand the sprites on its ground line at the bible's camera height.
Drive poses and states from the rules. Bring the palette into the CSS tokens so the interface belongs
to the same world. Then run `npx --no-install ga shots <dir>` and look. Most problems show up there: a sprite that
floats, a scale mismatch, or text over a busy area of the backdrop.

## Production list and in-engine review

At the style step, `ga next <dir>` drafts `design/art-plan.json` once. Read it with
`ga art plan <dir>`. Use `--json` for a fresh comparison after changing the engine or tools.
The preview leaves your edits intact. Before a template is installed both modes only preview.
Reconcile the draft with the selected concept, adding the actual props, poses, gestures,
effects and audio cues needed for the first decision. Follow dependencies and bind each result
to its scene object or event. Keep the plan private. A provider key alone does not authorize spending.

Build the opening, first input, and its two outcomes first. Compare real captures against the
chosen look at playing size. Check silhouettes, legibility, timing, material response and touch
targets. Replace the weakest asset or fix its staging, replay the same input, then extend the set.
Keep the concept, style, playable and delivery reviews on every budget.

For 3D and diorama starters, import `threeSurface` from `game/textures.js` and use the bundled
Three.js. Start with a shared 128px material for each surface, for example
`threeSurface(THREE, 'stone', { seed: 37, repeat: [3, 3] })`. Instance repeated props, bake
static geometry, and preserve the interaction silhouette when reducing detail. Test on the
target device. Keep camera framing and gameplay feedback when reducing shadows or post effects.

## Offline studio

Run `ga art studio` or `ga art studio --group vehicles --json` to inspect available IDs,
open search commands and optional generation routes. From a source checkout, serve the repository
root and preview `/harness/tools/art-kits/studio/gallery/`. List animated landscapes
with `--group landscapes`. Pair ink-river with ink-song, lantern-lake with
lantern-song and alpine-lake with alpine-song. For example, add
`<audio controls loop data-ga-studio="ink-song"></audio>` beside the visual slot.

For larger scenes, run `ga art studio --group scenes --json`. Choose an ID and
a new directory. These exports are separate from square canvas slots.

```sh
ga art studio --scene atlas-lodge --out lodge --models --frames 2 --fps 1 --json
```

Import create and shots from lodge/scene.mjs in the game. Call create(width,height)
once, then frame(seconds) on that instance to get the rendered canvas. Keep seconds
in [0, sum of shots). Call dispose() when leaving. The standalone module includes
its rendering dependencies. Keep the bundled notices. Enable --models only on
entries with models=true for static GLB editing. For tracks=true, add --tracks
to export the packaged procedural mix and any separate tracks using FFmpeg
(GA_FFMPEG). This does not require pre-rendered videos. Optional frames use headless
Chromium and write numbered PNGs at the selected cadence. Default exports build
source without starting Chromium. The marketing tool accepts the same PNG layout.
A rendered scene alone is preproduction footage. Label gameplay clips separately.

Follow the active art line. Review licences before
`ga art use`. For custom images follow the recipe and generation steps above. For models
and audio add the generated anchor and confirm costs before any paid command. Camera
searches and storyboards supply shot references. Implement the move with the local rig.

```html
<canvas data-ga-studio="motion-run" width="512" height="512"></canvas>
<canvas data-ga-studio="pickup" data-ga-once></canvas>
<button data-ga-studio="sound-pickup">Collect</button>
```

Run `ga art assemble <dir>`. Visual slots use square canvases. A one-shot starts when
its canvas receives `new Event('ga-play')`. Audio buttons play on click. Use an audio
element to control playback from a game event. 3D preview slots require the bundled
Three.js runtime from the 3d or diorama starter. Bind a static exported sprite instead
on devices without WebGL. Keep actual game controls and hit targets separate.

For direct engine use, set `"studio":["robot","glass","track","meter"]` in
`design/art-plan.json` and run assembly. Import `items` from `./ga-studio/selected.js`.
Use `item.build(THREE)` to obtain a model root and update(seconds), or
`item.draw(ctx, seconds)` for 512-unit illustrations. Loop at 2.4 seconds. The installed
`materials.js` exports `material(THREE, 'glass')`, `ui.js` exposes
`widget(ctx, 'meter', {value:0.65})` and `camera.js` exposes
`camera('track', seconds, {x,y})` plus `applyLayer(ctx, view, depth)`. Save and restore the
canvas around each layer. Use view.time for the slow-motion visual clock. The audio
module exports `wav(item.samples())` for PCM files. The voice cue is a synthetic greeting.
For actual dialogue call `speakLocal(line, 'zh-CN')` from the installed sound module
on user input. It returns false without an available local voice. Keep subtitles visible.
Use the voice generation route for a recorded file.

## Action frames and effects

Use `cast` for independent character poses, `props` for individual objects and `states` for
the same prop before and after an action. For a moving actor or prop use `motion`. For a
burst or splash use `vfx`. Supply one line per frame and keep the grid printed by the CLI.

```sh
ga art prompt <dir> motion --items walk.txt --name walk
ga art prompt <dir> vfx --items drops.txt --name splash --cols 4 --rows 3
ga art add <dir> splash.png --as splash --provider <tool> --grid 4x3 --fixed
```

Fixed cells preserve the common pivot, isolated particles and transparent holds. Check foot
contact and frame order in playback. A drifting drawing still needs redrawing. For offline
effects preview `art-kits/effects/gallery/` from the kits server. Copy `effects/effects.js`
from the art kits into the game and call `drawEffect(ctx, 'splash', progress, x, y, size)`
with progress from 0 to 1, or export a 4 × 3 transparent PNG with 384 px cells. Record the
local kit as the source for these exports. Use the generated line only for model outputs.

## Assemble the playable scene

Use a kit only when it fits the concept. Open `harness/tools/art-kits/cinematic/gallery/` on
a local server rooted at `harness/tools`. Choose from ink (painted cranes), coast (pixel harbour),
atrium (layered botanical glasshouse), alpine (3D mountain
terrain and water) or orbit (a shader-rendered planetary horizon with approximate geography).
The last two require the Three.js runtime from the 3d or diorama starter. For other subjects
compose original layers with the engine. Preserve the original simulation and input canvas.

Add one visible, sized backdrop canvas to `game/index.html`, behind the interactive layer.
Choose a scene with `data-ga-scene="coast"`. An optional `scene` object in `design/art-plan.json`
overrides the choice and sets `id`, `view` (wide, close or high), `effect` (boolean),
`quality` (low or high), `exposure` and `distance`. Set low for constrained devices.
For approved local media, add a `path` relative to `game/assets/` on the matching plan item.
Use only licensed files already in the ledger. Example markup for a backdrop and an effect:

```html
<canvas data-ga-scene="coast" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none"></canvas>
<audio data-ga-asset="contact-sound" preload="auto"></audio>
```

Run `ga art assemble <dir>`. It writes local sources into explicit img, audio and video slots
and installs the chosen runtime in `game/ga-scene/`. Trigger audio from game input. To change
the shot, dispatch a CustomEvent named `ga-shot` on the canvas with detail `{view:'close'}`.
The scene respects reduced motion. The assembly command captures the canvas in Chromium without
external requests, checks luminance and any supplied subject bounds, and compares revisions at
the same instant. Inspect `qa/scene/review.json` and the selected PNG. The best measured settings
live in `game/ga-scene/settings.js`. Update the plan to keep intentional edits across rebuilds.
A technical check cannot judge art direction. Verify the actual game on each target device
with `ga shots <dir> --art`, including the two different outcomes of the first choice.

## Optional image generation and visual critique

Run `ga art tier <dir>` to see configured routes. Key presence does not verify account access.
For Nano Banana 3 set GEMINI_API_KEY and choose the provider explicitly after preparing
the key art prompt. For MiniMax M4 set MINIMAX_API_KEY and optionally MINIMAX_REGION=cn
(default global). Obtain approval for cost and for sending the selected inputs first.

```sh
ga art gen <dir> --provider nano-banana-3 --as keyart --yes
ga art critique <dir> --provider minimax-m4 --image opening.png --image contact.png --yes
```

For reference images use `ga assets gen` with `--provider nano-banana-3 --image ref.png`
and a PNG output. For a text-only critique pass `--prompt` without images. Check suggestions
against the actual game, edit the affected asset or shot, then capture again. Critique is
advisory and never approves the style checkpoint. Offline assembly sends no screenshots.

## Short clips and sheets

Use a short clip only when the brief calls for it. For a free version stage the same shot in
the engine. Keep it skippable, provide a still and let the game simulation own every decision.
For an approved paid call use a generated hero on the gen line and an authorized first frame.
HappyWan requires DASHSCOPE_API_KEY and DASHSCOPE_WORKSPACE_ID with matching DASHSCOPE_REGION
(default ap-southeast-1). Seedance uses ARK_API_KEY on BytePlus Singapore. The first frame is
optional. Check the price and obtain approval before sending the prompt or reference.

```sh
ga art make <dir> video --as intro --provider happywan --image first.png --prompt "Slow dolly towards the dome" --seconds 5 --yes
ga art process <dir> <dir>/game/assets/video/intro.mp4 --out sheet.png --fps 8 --frames 16 --width 256
ga art process <dir> <dir>/game/assets/video/intro.mp4 --out small.mp4 --width 480
```

Choose `--provider seedance` for the other service. The generation command records the MP4
and hero link in the ledger. Local processing needs FFmpeg. Its outputs are working files.
Sheets retain the background. Check frame alignment, remove a flat background with
`ga art make <dir> cutout`, then import the approved sheet with the original source credit.

## Models, sound, voice and music

Run `npx --no-install ga art tier <dir>` first. It says what this machine can make for each kind (T0 code only,
T1 open libraries, T2 local models, T3 the person's paid key) and what would upgrade it. For every
asset, in this order:

1. **Search open libraries.** `npx --no-install ga art search <dir> "<words>" --kind model|texture|hdri|sound|music|image`,
   then `npx --no-install ga art use <dir> <id>`. The file, its ledger entry and its credit in `THIRD_PARTY_NOTICES.md`
   are written together. Use it only if it fits the bible; a mismatched free asset is worse than none.
2. **Generate.** `npx --no-install ga art make <dir> <kind> --as <name> …` with `cutout` (runs here), `image`
   (ComfyUI or a local command), `model` (Meshy or Tripo, `--rig biped --animations …`), `sound`,
   `voice` or `music` (ElevenLabs, or a local model). Paid calls need the person's key and `--yes`;
   say the price before you run one. Key art must exist first so everything links to it.
3. **Make it in code.** `harness/tools/art-kits/textures/textures.js` draws tileable wood, stone,
   brick, plaster, fabric, metal, grass, water and paper in the bible's palette; three.js lights and
   Web Audio cover lighting and sound; espeak-ng (`ga art make … voice --provider system`) speaks lines.
   With no voice at all, show the line as captions.

Licences: `harness/tools/art-recipes/tiers.json` marks which local models may ship in a game. Several
popular ones may not (non-commercial weights or outputs), and macOS system voices are for personal use
only, so they are never used for shipped lines.

## No image tool and no key

Write the bible anyway, then step down in this order and tell the owner which step the game is on.

1. **A local image model.** If `npx --no-install ga art tier <dir>` reports one (ComfyUI or a local command), make
   the key art and sheets with `npx --no-install ga art make <dir> image …` and continue from step 2 above. Check
   `harness/tools/art-recipes/tiers.json` that its outputs may ship.
2. **One open asset family.** Real drawn art beats code shapes. Look for one family that covers the
   cast, props, ground and interface in one hand. `npx --no-install ga art family` lists whole CC0 packs
   (pixel, 1-bit, flat vector, hand-drawn; top-down and side view) with their looks and palettes;
   `npx --no-install ga art family <dir> <id> --list` shows the files and `--only <groups>` imports the
   parts you need with their licence and credit. Next, a style pack that ships an open family whose
   look fits the bible. Only then `npx --no-install ga art search <dir> "<subject> sprites" --kind sprite`
   (and `--kind image` for backdrops), preferring results from the same author or pack, brought in with
   `npx --no-install ga art use <dir> <id>`. Declare `"art": { "line": "open" }`. Match palette, outline, scale and light before importing more. Never
   mix unrelated free images: a scene of mismatched assets is worse than a clean code-drawn one.
3. **Code-drawn kits, last.** Only when no family fits and the attempts are recorded in
   `design/art-route.json`: draw in code with the kits in `harness/tools/art-kits/` (textures and the
   3D diorama kit), following the code line in [art lines](../../ga-art-direction/references/art-lines.md).
   The template is added without `--style`.
   The bible's palette and light still shape it. Say plainly that this is the lowest tier.
