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
3. **Make it in code.** `harness/kits/art-kits/textures/textures.js` draws tileable wood, stone,
   brick, plaster, fabric, metal, grass, water and paper in the bible's palette; three.js lights and
   Web Audio cover lighting and sound; espeak-ng (`ga art make … voice --provider system`) speaks lines.
   With no voice at all, show the line as captions.

Licences: `harness/kits/art-recipes/tiers.json` marks which local models may ship in a game. Several
popular ones may not (non-commercial weights or outputs), and macOS system voices are for personal use
only, so they are never used for shipped lines.

## No image tool and no key

Write the bible anyway, then step down in this order and tell the owner which step the game is on.

1. **A local image model.** If `npx --no-install ga art tier <dir>` reports one (ComfyUI or a local command), make
   the key art and sheets with `npx --no-install ga art make <dir> image …` and continue from step 2 above. Check
   `harness/kits/art-recipes/tiers.json` that its outputs may ship.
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
   `design/art-route.json`: draw in code with the kits in `harness/kits/art-kits/` (textures and the
   3D diorama kit), following the code line in [art lines](../../ga-art-direction/references/art-lines.md).
   The template is added without `--style`.
   The bible's palette and light still shape it. Say plainly that this is the lowest tier.
