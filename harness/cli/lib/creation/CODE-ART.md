# Code2Anything

After setup, call `use_part` with `{"id":"code2anything"}`, or run
`ga kit PROJECT code2anything --json` after `ga start`. Everything runs from
local ES modules. No art download, image generator, font file or account.
The import in the result is relative to game/index.html. Read the small
drawing study in .agents/skills/ga-art-direction/references/code2anything.mjs
for another way to build an original silhouette and animate its joints.

## A playable opening from data

On an empty project pass the following object as `scene` to use_part or save
it outside game/ as scene.json and run `ga kit PROJECT code2anything --scene scene.json --json`.

```json
{
  "title":"Lamplighter", "goal":"Light seven lamps before the oil runs out",
  "world":"ruins", "style":"night", "hero":"rabbit", "mode":"plan", "seed":402,
  "levels":[{"target":7,"budget":5,"turns":3,"items":[
    {"prop":"lantern","label":"Ignite","gain":4,"cost":4},
    {"prop":"crystal","label":"Focus","gain":3,"cost":2},
    {"prop":"plant","label":"Grow","gain":1,"cost":0}
  ]}]
}
```

The editable entry imports game/scene.mjs. The kit preserves existing pages
and author edits. With use_part, the host only writes inside game/. Update
ga.json separately when using a manifest project. Use the real entry, e.g.
inspect_scene with steps ["#choice-0","#choice-1","#reset"]. Play on phone too.

- Each level has 2–4 items. Each action adds gain to score and subtracts cost
  from budget. A negative cost restores resources. Optional limit caps uses.
  Optional needs requires a minimum score. Running out of turns or options
  before reaching target loses. Overdrawing loses even if score hits target.
  Show the constraint that changes between levels in each level's goal.
- plan uses clicks, taps or number keys. sequence also requires order (array
  of zero-based indexes) and shows the pattern. catch uses lane taps and
  arrows. Its first steering action starts the clock. Drops consume turns,
  missed drops earn nothing. speed is milliseconds per drop. Retry restarts
  the current level with the same stream. Play each level to check feasibility.
- Pick world (forest, ruins, town, sea, harbor, desert, space), style
  (day, dusk, night, paper, frost), hero (fox, cat, rabbit, bear, robot, owl,
  pilot, spirit), props (airship, car, crate, crystal, cell, stone, plant, bottle,
  lantern, coin, hazard). Adjust head (.75–1.2), coat, jacket and colors
  (sky, mid, haze, light, far, near, ink, accent) with #rrggbb colors.

## Make the subject your own

For a game that needs other controls or a new subject, omit scene. Import
createStage, call begin(ms, pan) once a frame, draw the actors and your own
objects, call finish(), then label(). Pan is -1 to 1. Sprite y anchors the
feet. Point coordinates come from point(event) for a borderless canvas. Use
cue('move'|'won'|'lost'|'retry', x, y) inside a real gesture or transition.
Offer mute(true) and dispose() on teardown. No music is included.

The painter has no simulation or input loop. Inside game/part-code2anything/
change the generated skyline and foreground in world.mjs, proportions and
joint rotations in actors.mjs, material ramps in paint.mjs. A new object can
use stage.brush.local(x,y,angle,draw,scale) and stage.brush.volume(x,y,rx,ry,color)
with the same lighting. Add its name to props in index.mjs for data-driven use.
Check the subject against the original request. If a surface, vehicle or
character has no suitable equivalent, implement that silhouette. Keep the
camera's focal point and hit areas aligned. Compare the opening, an input,
a mistake and a recovery at actual play size. The generated opening does
not establish a complete game or satisfy a release gate.
