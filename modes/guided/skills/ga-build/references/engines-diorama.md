# Diorama engine

`npx --no-install ga init <dir> --id <id> --title "<title>" --engine diorama` copies the diorama kit into
`game/diorama/` and a playable farm-yard sample into `game/main.js`. The kit holds the look: a
three-band toon ramp with ink outlines, warm sun and sky light, soft shadows, a fixed camera per
orientation, a curated palette and a chibi cast with faces, poses and emotes. A game only says
*what* is in the scene and *where it belongs*. That is why it looks good with any model behind it,
and with no 3D-model service or key.

## Rules

1. Compose with the kit's words only. Do not write meshes, materials, lights, shaders or camera
   code; if a thing is missing, use the nearest prop and give it a palette colour.
2. Place by slot, not by coordinates. The kit finds a free spot, turns the thing the right way and
   throws an error that names what to try when there is no room.
3. Give an `id` to everything the player acts on or that speaks. Rules name those ids in `at`;
   the view puts a hotspot on them and `d.pick()` turns a click on them into the same action.
4. Keep `window.__GA_LAYOUT__ = () => d.audit()`. The art suite runs it in every captured frame on
   desktop and phone (A18) and prints each problem with its fix. Fix the scene, not the check.
5. Big moments use the kit's staging, not pop-ups: `d.react`, `d.talk`, `d.sparkle`, `d.punch`,
   `d.celebrate`, `d.mood('gold' | 'night')`.

## Words

```js
d.room({ w: 16, d: 12, floor: 'planks' | 'tiles', windows: [-4.5, 4.5] });  // or d.yard({ w: 22, d: 16 })
d.prop(kind, { slot, id, scale, ...kindOptions });
d.person(id, { slot, outfit, hairStyle, hair, hat, apron, glasses, tie, accessory, face, scale, seated });
d.bake();                       // after the static set, before live props
d.mood('day' | 'gold' | 'dusk' | 'night');
d.react(id, face, { emote: '!' | '?' | '♥' | '…' | '♪' | '✓' | '✗' }); d.talk(id, seconds);
person.setPose('idle' | 'point' | 'cheer' | 'slump' | 'think' | 'carry' | 'shrug' | 'wave' | 'work');
```

Prop kinds: table, desk, chair, stool, bench, counter, shelf, cabinet, crate, barrel, sack,
plant, tree, pine, bush, rock, fence, lamp, lantern, sign, rug, papers, cup, jar, oven, stove,
cart, bed, stall, well, house, flower, board, clock, bread, pot, anvil, mailbox, easel, books, observatory, telescope, orrery.

For a sky-watching scene, put the observatory in a yard's `back` slot and the tripod telescope on
the `floor`. The orrery fits on a large table at `scale: 0.5`. All three accept `color` for the enamel
finish. The orrery's two planets move with `d.update` and pause for reduced motion. Their orbits
are decorative. Drive any assessed orbital mechanics with the game's own simulation.
In a repository checkout, preview `harness/tools/art-kits/diorama/gallery/index.html?scene=observatory&look=clay`.

Faces: neutral, happy, smile, angry, worried, shocked, sad, thinking. Hair: short, bun, bob, long,
ponytail, spiky, bald, cap, curls, none. Hats: chef, straw, beanie, helmet, crown. Looks
(`createDiorama(host, { look })`): toon (default), lowpoly, clay, voxel.

Slots: `back-wall`, `left-wall`, `corner`, `floor`, `front` in a room; `back`, `left`, `right`,
`front`, `floor` in a yard; and relative to an id: `behind:<id>` (faces the camera, e.g. a baker
behind the counter), `front:<id>` (three-quarter turn toward the target), `beside:<id>`,
`on:<id>` (stacks on its top), `around:<id>` (chairs around a table).

## Finish (built in, do not rebuild)

The kit already renders with a finished image pipeline: ambient occlusion in creases, bloom on lamps and
glowing things only, neutral tone mapping that keeps the palette, a warm grade, vignette, and a tilt-shift
focus band that makes the set read as a miniature. It also adds a gradient sky with a sun glow, distance
fog, environment light, bevelled box edges, floating dust (fireflies at dusk and night), and in `yard()`
rolling terrain, a draped path with edging stones and swaying instanced grass that keeps clear of every
placed prop. Do not add another renderer pass, EffectComposer or lights on top. To tune, change
`d.post.settings` (`bloom`, `threshold`, `exposure`, `focus`, `band`, `tilt`, `saturation`, `vignette`,
`ao`); `d.mood()` already sets the grade per mood. Software renderers in headless checks skip the post
chain on purpose, so judge the look in a real browser (or `?quality=full`).

## Audit messages

| Code | Meaning | Usual fix |
|---|---|---|
| overlap | two things pass through each other | place one of them with a slot |
| offscreen | a person, or most of a named prop, is outside the frame | move it toward the middle |
| under-hud | the top of a named thing is under the top HUD band | move it forward |
| tiny | a named thing is under 7% of the screen | bring it forward or scale it up |
| hidden-face | something stands between the camera and a face | move the person or the thing in front |
| bare-floor | most of the visible floor is empty | add props in the named region or shrink the room |
| back-turned (warning) | only the back of a named person's head shows | turn them if they speak or react |

Calibration lives in `harness/tools/art-kits/diorama/gallery/audit.html`: the healthy scenes pass
and each broken scene fails its own check at 1280×720.
