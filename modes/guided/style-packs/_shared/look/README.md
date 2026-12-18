# Canvas look contract

Call `createLook(pack)` once per Canvas host, then use `look.frame(output, frame, key, fixed, dynamic)`.
`frame.viewport` provides the logical width and height as `w` and `h`. The host sets the output's
device-pixel transform and supplies `time` in seconds, `reducedMotion` and the locale. The fixed
callback is cached by viewport and key. Change the key when the static scene changes. The dynamic
callback runs in the template's painter order each frame. Packs can request fractional resolution
for a nearest-neighbor blit.

All descriptors take a semantic `role` and can have a stable `id`. Screen coordinates are the
default. For world-space positions, set `space: 'world'` and supply `frame.project(point)`; sizes
and stroke widths stay in logical pixels. Points can be objects or coordinate pairs. A rectangle
uses `{x, y, width, height}`, with a corner origin except for a hint that specifies a separate
center in `at`. A screen-space `polygon` can carry projected corners alongside a rectangular
texture area. An actor's position is its foot anchor. The template owns layout, collision and
pointer geometry, action timing, copy and accessibility.

| Method | Descriptor | Rendering |
|---|---|---|
| `background` | `bounds, depth, seed, horizon, landmarks, polygon, beams, phase, variant` | Cached landmarks and dynamic atmospheric layers |
| `entity` | `kind, variant, at, size, widthScale, facing, pose, state, phase, anchors` | Actor pose, prop silhouette and attached gear |
| `tile` | `footprint, polygon, elevation, adjacency, state, variant, seed` | Terrain, borders and material marks |
| `link` | `points, curve, width, direction, state, phase, endpoints` | Connected marks such as rails and axis indicators |
| `surface` | `kind, box, state, title, slots, iconRole, face, emphasis` | Panel and card treatments |
| `meter` | `kind, box, value, range, target, thresholds, ticks, samples, label, state, phase` | Bar, pip, dial and trace treatments |
| `hint` | `at, box, polygon, direction, targetId, state, label, deltas, priority` | Footing, warnings, focus and action labels |
| `effect` | `at, direction, path, area, strength, tone, age, duration, seed` | Bounded reactions and trails with static reduced-motion cues |

Pass an existing `element` to `surface`, `meter` or `hint` to use the DOM treatment. The host
returns the same element after setting presentation data attributes. Load the shared `overlay.css`
and the selected pack's `look.css` after the host's layout rules. The caller retains content, ARIA,
events and positioning.

A pack declares each method with a `fallback` painter and a map of specialized roles. A role uses
`role(paint, states)` to record its supported states. All unknown Canvas roles use the pack's
fallback for that method. Call `coverage(pack, [{method, role, states}])` to count fully covered
roles and report missing roles or required interaction states. DOM and Canvas can use the same
role vocabulary. Each pack can interpret optional descriptor fields independently.

## Run material conformance

`node scripts/check-pack-materials.mjs --out <evidence-dir>` uses the registry's declared looks
and creates each package through `ga init --template <template> --pack <pack>`. Add
`--manifest <file>` to select a pilot cohort with one `template pack` pair per line. Add
`--pack <id> --smoke` to run launch, render and readability for one pack.

The check reads the assembled renderer through `packForLook` and validates the template's
required roles and states. The swatch compares drawing commands for eight primitives while
ignoring color. Matched browser captures compare the rules state and legal inputs at the same
viewport and use the same click or tap point. Hit regions must contain the paired control's
center, which permits typography to change a control's dimensions.

Share only `blind/` with the independent reviewer. With a healthy capture, run
`node scripts/check-pack-materials.mjs --receipt <evidence-dir>/receipt.json --ballot <file>`.
The ballot JSON contains `reviewer` and `responses`, keyed by the image IDs on the board.
Each response is a pack ID or `indistinguishable`. The report gives overall accuracy and the
per-pack confusion counts. A balanced cohort must reach 90% accuracy and catch the recolor
controls. The owner uses `comparison.html` for the separate side-by-side review.

## Bind content to template roles

Keep one topic file at `game/data/content.json`. Use the template's role IDs as keys and retain the
same role IDs across topics. A binding has a `noun` locale table, a `visual` with one `asset` path
or `symbol` ID, and optional role-scoped `cues`. Each cue has a `text` locale table and may have a
`unit` locale table for rule deltas.

```json
{
  "roles": {
    "destination": {
      "noun": { "en": "Sorting bin", "zh-CN": "分拣箱" },
      "visual": { "asset": "assets/props/bin.webp" },
      "cues": {
        "transfer": {
          "text": { "en": "Parcels sorted", "zh-CN": "已分拣包裹" },
          "unit": { "en": "parcels", "zh-CN": "件" }
        }
      }
    }
  }
}
```

Create the binding table at startup with `createContentBindings(topic, { required, fallbacks })` from
`content.mjs`. List all critical roles in `required`. A fallback is a complete binding keyed by
that exact role, with its own noun and visual. A role with neither binding throws during startup.
An invalid authored binding also throws. Asset paths resolve against the game root. Load and check
the asset in the host's existing asset loader and include it in the asset ledger. `symbol` is an
explicit identifier for an illustration the selected pack can draw. Supply a usable symbol for a
deliberate procedural fallback. Template title and subtitle slots continue to use `XXX`.

Pass `{ content }` to `createLook(pack, { content })`. For Canvas, the painter reads
`descriptor.content` when `descriptor.role` has a binding. Use `descriptor.contentRole` to bind a
different role explicitly. Spelling an explicit role incorrectly throws. The descriptor still owns
coordinates, pose and semantic state. For text, alt text and other DOM content, the host can read
`content.require(role)` and choose the current locale. Keep DOM ownership and the existing game
simulation and hit tests in the template. Invalidate the fixed-layer cache on a content swap.

## Present a decision at the object

Construct `createPresentation(content, { motion }, pack.presentation)` from `presentation.mjs`
using `motion` from the authored pack manifest. Create an event from the latest committed rules
result, or the input witness for a rejected action. The five kinds are `contact`, `rejected-action`,
`transfer`, `state-change` and `terminal-payoff`. Keep the template's event ID, point `at`, optional
`anchors` such as `{ from }`, optional `space: 'world'`, and semantic `state`. A terminal event uses
the actual result state, such as `won` or `lost`. Use the affected `objectRole` and optional
`sourceRole` to load topic objects. A named `cueId` and each key of `deltas` resolve on the
affected object. Delta values come from committed game state, including signed and zero values.

```js
const event = presentation.event({
  id: effect.id,
  kind: 'transfer',
  at: destinationPoint,
  anchors: { from: sourcePoint },
  objectRole: 'destination',
  sourceRole: 'payload',
  cueId: 'transfer',
  deltas: { transfer: confirmedAmount },
});
const cue = presentation.sample(event, ageMs, reducedMotion);
if (cue) look.effect(cue);
```

Sample in the dynamic layer with elapsed presentation milliseconds. A pack can choose `stamp`,
`held-pose` or `particles` in `pack.presentation.default` and override the treatment, duration or
easing per kind. Duration defaults to the pack's `motion.actionMs` through `motionTheme`. Canvas
easing defaults to the kit's `easeOut`. The sample exposes linear `phase` and `easedPhase`, and
returns `null` before the event starts or when it expires. Particle painters receive an explicit
count, limited to 16 per event. Reduced motion supplies a steady pose or stamp for the same event
window, using phase 1 and zero particles. Keep the post-action state visible after the cue expires.
Action availability and the rules commit stay independent of the cue's clock. Clear stale cues on
retry and sample with the current reduced-motion setting so a mid-effect preference change takes
effect on the next frame.

## Wire the pilot templates

Add `_shared/look/content.mjs`, `_shared/look/presentation.mjs` and `_shared/recipes.mjs` to the
materializer's existing copy list under `game/look-packs/`. Copy the selected topic file to
`game/data/content.json`. In the generated `game/art-look.js`, use the existing base pack and
adapter, then instantiate the two shared modules as follows. The materializer emits `motion` from
the selected look's pack manifest alongside the imports.

```js
import topic from './data/content.json' with { type: 'json' };
import { createContentBindings } from './look-packs/_shared/look/content.mjs';
import { createPresentation } from './look-packs/_shared/look/presentation.mjs';

export const content = createContentBindings(topic, { required: criticalRoles });
export const presentation = createPresentation(content, { motion }, pack.presentation);
// Pass { content } to the existing createLook call, including inside newLook factories.
```

| Template | Binding and scene changes |
|---|---|
| `action-rpg` | Declare `mechanic` and `drive` critical. In `game/stage.js`, bind the active fixture and mechanic. In `feedback()`, use the existing `impact` ID and `contactAt` for contact or rejection, preserving the worker's foot anchor as `anchors.from`. Use the existing release count change as a signed delta, and retain the warning sweep at the cells it affects. Draw `terminal-payoff` at the existing result anchor in `drawStage()`. Sample reduced cues before the current moving-effect guard. |
| `card-duel` | Start with the active card and receiving piece as critical (`duel-card` and `duel-terminal`). In `game/scene.js`, supply the bound part to the glyph painter in `paintGlyph()` and take the played card's resolved noun from `game/shell.js`. In `createGauge()` or `createHallPainter()`, derive a transfer at the active piece from `last.kind === 'connect'`, taking the reading change from `reading - last.from`. Use the resolver's verdict for a terminal payoff alongside the deciding piece. Include the active cue in the frame signature so it can expire in reduced mode. The existing legacy adapter needs a `presentation` effect role before opting in. |
| `city-builder` | Start with `city-building` and `city-crossing` as critical. In `game/scene.js`, bind each building or crossing to the current topic. Use the existing `city-project-response` ID and its lot point for state changes and rejections. Use `delivery.from` and the resolved landing as transfer anchors, with the committed `served` value as a cue delta. Place the terminal payoff at the lot or crossing that decided it. Sample static responses outside the current `moving` guard. |

Materialize one mechanic with two unrelated topic files and three packs. Replay the same input for
one topic across packs and compare hit targets and final state. Under one pack, inspect the two
topics' props and rule cues at the matched contact and result. Capture the bilingual opening on
desktop and phone, then capture mid-play and results with both motion settings for review.
