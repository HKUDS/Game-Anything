---
name: ga-art-direction
description: Set the look of a Game-Anything game before polishing. Write the art bible and choose the art route before the template, then have the owner approve the style from key art and a live first move. Develop the reference board and style studies before ga-art-polish. Not for polishing an established look.
---

# Art direction

## Approve the style

Write the art bible with `npx --no-install ga art bible <dir>` (`design/art-bible.json`) and
choose the art route at step 4 of `ga next`, before the template. Take the place, responsive cast and
payoff from the chosen [experience target](../ga-game-design/references/mda.md). At step 6, make a styled, playable first move before asking for the style decision. Show where the player acts and where its consequence lands
on the desktop and target touch layouts. Keep the key art separate from the board. Render the title
and interface in the game. In the first contact frame the target and its changed state should be
readable together. Declare the assets carrying the scene in the [asset ledger](../ga-assets/SKILL.md).

Write `design/art-play.json` and run `npx --no-install ga shots <dir> --art`. Use one `firstMove`
entry per platform, including `desktop`. Each entry uses a [live input witness](../../kits/schemas/game-api.md)
and observes a state value that changes because of the input. Use selectors for taps and touch
drag coordinates for a canvas where needed. A real placement, redirection or timing decision makes
a suitable first move. Keep the capture seed fixed.

```json
{
  "version": 1,
  "seed": 7,
  "firstMove": {
    "desktop": {"id":"plant","events":[{"kind":"click","target":"#sunny-bed"}],"expect":{"source":"state","path":["bed","planted"],"equals":true}},
    "phone": {"id":"plant","events":[{"kind":"click","target":"#sunny-bed"}],"expect":{"source":"state","path":["bed","planted"],"equals":true}}
  }
}
```

Open `npx --no-install ga checkpoint <dir> style --still <key-art>` and inspect the comparison
in the owner’s language. The page offers one style decision and a link to the frozen preview. Use
the host's private preview for another device. Record the same key art, `--art-capture` ID and
revision with the owner’s verdict. The desktop and touch views are captured in each shipped locale.

For an original project style, set `ga.json.style` to
`{ "source": "project", "artBible": "design/art.md", "palette": "design/palette.json", "fonts": [] }`.
The palette file accepts a JSON array or map of six-digit hex colors. To declare typography and
UI sizes, use the same `style.palette` path for a JSON definition such as
`{"palette":{"ink":"#22303c"},"properties":{"--project-font":"system-ui, sans-serif","--project-body":"18px"}}`.
Expose each palette colour and each declared property as CSS custom properties on `:root`.
Use the declared properties in font, spacing and sizing declarations. Read the same tokens
when drawing text on canvas. Derive blends and opacity from approved colours. Keep live inline
styles for positioning. List shipped fonts by their package-relative paths under `game/` and
load them locally. Style packs can also carry checksum-pinned fonts and their upstream licence
texts under `game/style-pack/`.

Run `npx --no-install ga verify <dir> --only style --json` to get the
`projectStyleDigest` for the independent art review. Include it with the current build digest
and the reviewer's screenshot verdict. For built-in styles, set `source` to `builtin` with the
pack ID. Existing `style.pack` declarations retain their meaning.
[Checkpoint commands](../../README.md#checkpoint-commands)

## Greybox and playable slice

After the owner approves the style, develop the full board, crowded decision,
motion and failure strip, and engine proof in §§0–4 within the approved look. Compare the current
opening, mid-play and result against the chosen target and matched references.
Add an `outcomes` object to `design/art-play.json` with its `platform`, shipped `locale`, and
`success` and `failure` input witnesses. Run the two paths from the same seed and observe the same
state field. The success must end `won` and the failure `lost`. Capture again with `ga shots --art`.
Give a separate reviewer the live build and captured frames. Ask them to identify the actionable
object at contact and explain what they saw change in each outcome. In `design/slice-scores.json`,
put the printed capture ID in `artReview.capture`, the contact path and description in
`artReview.object` (`shot`, `what`), and each outcome path and explanation in
`artReview.success` and `artReview.failure` (`shot`, `because`).

Outputs include `design/art-bible.json` (from step 4), `design/references.md`, `design/refs/`
(saved reference images), `design/art.md` (the longer art notes), three style frames and the chosen visual target in `design/targets/`, `look` in `ga.json`, and
`game/assets/manifest.json` if any file assets ship.

## 0. The playable scene

A playable scene fills the viewport and places the characters, tools and decisions in the world.
Keep actionable objects and their consequences visible in the same space.

1. **A place on screen.** A staged scene seen through a chosen camera (cutaway diorama, street,
   lab bench, battlefield, star map, a body seen from inside) that fills the screen edge to edge.
2. **The scene reacts.** Show a visible response at the subject of the action. A character-led
   game uses expressive cast and anchored speech. The portfolio's separate `life` suite
   requires live cast, barks and a reciprocal NPC exchange.
3. **The player touches the scene.** Actions sit on things in the world (a customer, a valve, a
   lever, a map tile), not on a list of buttons.
4. **Big moments are staged.** Ceremonies (a dice check, a stamp slamming down, the camera
   pushing in, slow motion, a crowd reacting) with sound, timed to the result.
5. **The UI is part of the art.** Use in-world instruments, local cues, a small overlay or an
   edge HUD in the game's own graphic language. Leave the action and its consequences visible.
6. **A bold identity.** The chosen treatment guides framing, materials, UI and characters.
   Give important state changes a recognisable cue through colour, motion, shape or light.

`npx --no-install ga validate` measures 1, 3 and the word count (`world` suite: world ≥ 60% of the desktop screen,
≥ 60% of actions on world objects, median ≤ 80 words). Points 2, 4, 5 and 6 are judged by the
independent art review. **The reference is the bar for game-ness and finish, never the style to
copy.** Each game finds its own style from its setting.

For a character-led diorama, use the owner's reference for visible speakers, physical exchanges and
scene-sized ceremonies. Stage the cast, contact point and consequence in the same shot.
For an abstract game, the affected object or shape can be the painted focal subject in
`__GA_ART_STAGE__`. Give it stable bounds, a contact point and consecutive roots in the same
shot. Bind the witness to a real input that changes the object visibly. Dialogue-led games can show shifts through staging and responsive typesetting. In 2D, overlapping silhouettes and planted feet establish depth; in 2.5D or 3D,
use floor planes and ground contacts. Each medium needs quiet world motion and
an action that changes visibly from anticipation through contact to recovery.

During the greybox and slice, block the opening, a crowded decision, the signature action
and both endings before drawing finished assets. Check desktop, the shipped portrait size
and 320 × 568. Mark the visible cast,
the live object, the planted point and the screen area they sweep through during the action.
Reserve that area when placing speech, labels and HUD. Prove the longest string in each
locale and include declared landscape. Use the
[style-specific staging recipes and browser witness](references/staging.md).

Choose the project's style and dimension for the brief, then record them in the art bible
before choosing asset sources. When submitting to a catalogue, compare the look against its
explicitly registered games.
Generic painterly realism, glossy concept-art lighting and stock fantasy styling are
banned defaults. Use those treatments only with an explicit allocation and a reference
showing how the treatment serves the game at play scale.

Polish in short rounds against matched reference frames. Compare the same camera, action
and outcome after each change. Code-drawn scenes, open-licence assets and generated art
can all use the same review process (§3).

## 1. Reference board first (≥ 10 real sources)

For the greybox and slice board, research real work in the same genre and setting: shipped games,
broadcasts, art-director interviews, GDC talks, technical breakdowns, photos of the real place.
Write `design/references.md` by describing each source’s genre, mechanism and observable trait.
Keep reference titles and source URLs in private review notes when the public design would identify another game.
Record a local `design/refs/` frame path with its palette logic, lighting, silhouette rule, layout or density.
Open each source. Save the exact frames you will compare in `design/refs/` and name the
moment and, for video, the timestamp. Cover the opening, a busy decision, the biggest action
and an outcome. Pair the owner's frames with genre references that show the same kind of
moment and camera scale.
If a moment has no comparable frame, record the gap and find a closer match. Learn principles
from these sources and use original assets, characters and layouts.

## 2. The art bible (`design/art-bible.json`, with notes in `design/art.md`)

`ga art bible <dir>` checks the core fields in `design/art-bible.json` at step 4. Keep the longer
notes below in `design/art.md`, one line each:
- **Mood** and what the player should feel at first sight.
- **Style and dimension**: one controlled style from the manifest schema and one of
  `2d`, `2.5d` or `3d`. Specify how the material shapes the cast, terrain and HUD.
- **Camera** and framing: the world fills the screen (≥ 60% at desktop, edge to edge, no side
  panels). Specify ground, foreground and elevation, how actors sort against props, camera
  scale, and where portrait bubbles and the two thin HUD bands can fit.
- **Shapes**: the shape language and the silhouette rule (every unit kind readable in black).
- **Values**: a greyscale thumbnail plan with 2–4 value groups, one dominant, and the focal
  point in the opposite group; the eye goes to contrast.
- **Palette** with roles (ground, ink, accent, danger, money, highlight), each a 5-step ramp
  with hue-shifted shadows and lights (handbook §3); role colours unique; saturation budget
  spent at the focus; colours traced to references.
- **Materials and light**: the key light as a unit vector, the ambient (shadow) colour, light
  pools, rim light, ambient occlusion, and how day/night/event states change the light map
  (never a translucent veil).
- **Detail density**: high at focal points, calm elsewhere; no large empty or flat areas.
- **Motion**: quiet activity (breathing, work, patrol), where characters look during dialogue,
  which bodies answer an action, and how the biggest moments read from anticipation to settle.
- **Identity** (`## Identity`): one concept from the theme that sets the frame device, the
  background (with a colourway per game state), the UI skin and the character conceit, plus the
  two or three ceremony moments (handbook §13). Learn the reference's principles; never copy
  its concept, assets or layout.
- **Signature**: the one idea people remember.
- **Visual target** (`## Visual target`): link the chosen images, ceremony strip, and matched
  board frames. Name the actor, target, strongest contrast and protected screen area per
  aspect ratio. Give each important claim an observable check for the playable slice (§4).
- **Never**: a text column, cards or a button list as the main screen; emoji as art, plain rectangles or circles standing in for characters, one body
  template recoloured for everyone, flat fills without light, cheap glow, text baked into images,
  incoherent palettes, stock controls or imagery that obscures the action.

## 3. Choose the art line and the source of every visual element

Follow the route in `design/art-route.json`, chosen in this order: **gen** (the host's image
tool or the owner's key, see [generated art](../game-anything/references/generated-art.md)), a
local image model (also **gen**), **open** (one coherent asset family from `ga art family`, then
`ga art search`), and **code** last. Read [`references/art-lines.md`](references/art-lines.md) for
the chosen line. On the code route, pick a look code can reach from
[the nine code-art recipes](references/code-art-recipes.md) and check the screenshot against its
list. Within any route, code still draws what gains precision from geometry, shaders, pixel grids
or live simulation. Every generated asset follows the frozen style, camera and motion requirements.
Record the reason and the source of each layer in `design/art.md`. Declare
`"art": { "line": ... }` in `ga.json` according to the assets that ship. State-driven world
composition, UI, motion and effects live in the renderer on every line. Record shipped file
provenance in `game/assets/manifest.json` and run `npx --no-install ga assets check`.

Generate parametrically from the game's own data (the map, the queue, the level size) so
positions and scale always match the rules and one generator yields many variants.

Read `references/ai-3d-techniques.md`: what the best AI-made browser games do (visual target
first, hero assets as scripts, light first, visual QA, a designed shell, a performance budget).

## 4. Explore at Style Review, Then Develop the Approved Look

There is **no house style**: no default palette, font, material or stylisation. A default is how
three different textbooks came out as the same warm-paper card app.

1. **Find the world of the activity.** Where does this happen?
   Who works there, what do they hold, what goes wrong there? (Mechanics live in a workshop, a
   launch pad, a rollercoaster yard; a dynasty lives in a court, a frontier, a market.) The world
   decides the camera and the characters before any colour is chosen.
2. **Explore before approval.** For a catalogue assignment make three visible studies of the key moment and vary at least two of the following axes. Private projects can use the same exercise when a real style choice is unresolved. Keep exploratory studies local. The owner sees one key-art still beside live opening and contact frames:
   **stylisation** (surface or edge treatment, handbook §7), **palette family** (hue range and value key: night/neon,
   high-key pastel, earth, ink-and-one-colour, saturated pop), **camera** (side view, top-down,
   isometric cutaway, first-person instrument, map), **material conceit** (what everything is
   "made of": paper cut-outs, enamel signs, chalk, blueprint, clay, glass, woodcut, neon tube).
   Draw the concepts in Canvas, SVG or 3D, then export raster screenshots. A study can
   incorporate cleared assets or generated elements directed by the style and dimension
   allocation. Put the cast, actionable object,
   contact surface, intended light and HUD footprint in each frame. Keep the alternates in
   `qa/art/style-frames/` and generation prompts in `design/prompts/`.
3. **Score them** in `design/art.md` `## Style choice` for fit to the playable world and fit to the
   audience, how close the chosen line can get to the bar in §0, and distance
   from every other game already in this workspace (`ls games/*/ga.json`, read their `look`).
   Pick one and say why. Put its treatment into the playable preview. Keep the alternate frames in
   `qa/art/style-frames/`.
4. **Freeze the chosen target.** Save the selected full-screen play frame and its deliberately
   recomposed portrait counterpart in `design/targets/`. Add a short anticipation → impact →
   settle strip for the signature action and a distinct failure frame. Mark the actor and
   target anchors, where major forms overlap, the value hierarchy and HUD safe areas in
   `design/art.md`. Give each frame a matched board image and one visible check, such as
   “the actor, lever and moving gate are all visible through impact on phone.” Keep localized
   UI as a separate overlay in the target mockup. If the direction changes, keep the earlier
   target and explain the change in the art bible before comparing another round.
5. **Prove it in the engine.** Make one playable beat with the actual camera, actor or creature,
   prop, light, HUD and physical response, including a readable consequence when it goes wrong.
   Show the target, `npx --no-install ga art-shots <dir> --round 0 --all` and the closest board frame side by
   side. Check desktop, portrait and each release locale at play size. Rework camera, asset family,
   rig or light here if the screen misses the target. Use the proved slice to scale production.
6. Declare `look.dimension` and `look.style` in `ga.json` using the
   [manifest schema](../../kits/schemas/ga.schema.json). Keep one short phrase each for
   `stylisation`, `palette`, `camera` and `conceit`. A swatch array also works for
   `palette`. The catalogue check compares the registered entries for repeated style keys
   and close matches on the descriptive axes.
7. Ship an `anim.cases` replay for the live motion gate. Preview the screen at rest, after
   ordinary inputs and through the biggest ceremony. Check that reduced motion preserves a
   local visible cue and the same rules outcome. [Motion cases](../ga-animation/references/verification.md)

## Code-art craft

Read the [canvas recipes and worked example](references/code-art-craft.md) before drawing.

- **Crisp, full frame**: canvas backing store = CSS box × `devicePixelRatio`. Use a uniform
  camera scale and reframe the active area in portrait. Fill the frame with world dressing
  outside that safe area. Check crispness on the 3× art capture and recover render cost through
  caching, LOD or effect buffers (§14).
- **Order of work**: frame → value plan → shapes → palette ramps → light and material → texture
  → set dressing → motion → UI skin. Check the greyscale and squint views before adding detail
  (§2).
- **Light every object**: form shadow, contact shadow, hue-shifted shadows, rim on characters,
  and a light map for dim states (§4).
- **Texture with seeded noise** at two or more scales, baked once, with low amplitude, and
  every repeated element jittered (§5, §10).
- **Characters from a constructed parts kit** (neck, hands, feet, ≥ 3 body types, props by
  intent), passing the silhouette test. Reuse a mature open-source set when the kit can't reach
  the reference (§8).
- **Eased, layered motion** following the 12 principles: anticipation, arcs, squash and settle,
  follow-through, idle life (§9). Effects in three phases (§11).
- **UI built from the world's materials**, with no empty panels and overlays kept off the
  focal point (§12).
- **One graphic identity** across frame, background, UI and characters; game states change the
  identity's colourways rather than overlaying it (§13).
- Use `harness/skills/ga-art-review/references/rubric.md` to judge the playable proof at actual scale.
  Use the ceremony strip and matching gameplay clips to assess motion.

## Direction for a game with a selected style pack

For a game with `ga.json.style.pack`, the pack's playable sample and cited screenshots
supply the visual target for the first slice. Open and play the sample. Record the
camera, focal silhouette, ground contact, light and HUD placement you will carry into
the game's own scene. Freeze those decisions in the art bible before assembling the
slice. Use the pinned human-made art family, tokens and kit. Scope the world and its
actions to the user's domain and scene. Record any user-approved palette overrides and
their reference in the art bible. [Style packs](../../kits/style-packs/README.md)

Use the staged construction and polish steps above against this fixed target. Prepare the
opening, mid-play and result beside the sample and its closest cited reference. Use the
reference for visual criteria and the sample for the chosen style's implementation.
